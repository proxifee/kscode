//! KsCode C13: `.openidea/settings.toml` changed on disk while the project is open (a plugin
//! importing `.vscode/sftp.json` as deployment servers, an editor, a pull) is read again, and the
//! window is told to load its settings again. Before, the project kept the values from when it
//! opened, and Settings › Deployment showed no servers until the project was opened again.

use ide_core::{EventSink, IdeEvent, SharedSink};
use ide_host::{Host, HostConfig};
use parking_lot::Mutex;
use std::sync::Arc;
use std::time::{Duration, Instant};

#[derive(Default)]
struct Events(Mutex<Vec<IdeEvent>>);

impl EventSink for Events {
    fn emit(&self, e: IdeEvent) {
        self.0.lock().push(e);
    }
}

fn wait_for(what: &str, mut done: impl FnMut() -> bool) {
    let deadline = Instant::now() + Duration::from_secs(20);
    while !done() {
        assert!(Instant::now() < deadline, "timed out waiting for {what}");
        std::thread::sleep(Duration::from_millis(20));
    }
}

#[test]
fn a_settings_file_written_outside_the_dialog_is_read_again() {
    let tmp = tempfile::tempdir().unwrap();
    let tmp = dunce::canonicalize(tmp.path()).unwrap();
    let project = tmp.join("shop.de");
    std::fs::create_dir_all(project.join("src")).unwrap();

    let runtime = tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build().unwrap();
    let events = Arc::new(Events::default());
    let sink_events = events.clone();
    let base = tmp.join("host");
    let host = Arc::new(Host::new(HostConfig {
        config_dir: base.join("config"),
        data_dir: base.join("data"),
        local_data_dir: base.join("data"),
        languages: Arc::new(ide_language::LanguageRegistry::load(None).unwrap()),
        syntax: Arc::default(),
        sink_for: Box::new(move |_| sink_events.clone() as SharedSink),
        owner: |w| w,
        runtime: runtime.handle().clone(),
        project_environment: false,
    }));
    host.trust.decide(&project, true, false).unwrap();
    runtime.block_on(ide_host::ops::project::open(&host, "main", &project)).unwrap();
    let servers = || ide_host::ops::project::settings_get(&host, "main").deployment.servers.len();
    assert_eq!(servers(), 0);
    let told = || {
        events.0.lock().iter().any(|e| matches!(e, IdeEvent::SettingsChanged { key } if key == "project.settingsFile"))
    };
    // the watcher is up before the file is written
    std::thread::sleep(Duration::from_millis(300));

    // what inovanet.deploy writes for a project's sftp.json (one FTP server)
    std::fs::create_dir_all(project.join(".openidea")).unwrap();
    std::fs::write(
        project.join(".openidea/settings.toml"),
        r#"[deployment]
servers = [{ id = "sftpjson-1", kind = "ftp", name = "Shop", ftp = { host = "ftp.shop.de", port = 21, user = "u" }, rootPath = "/", mappings = [{ local = "", deployment = "/html/shop" }] }]
defaultServer = "sftpjson-1"
autoUpload = "onExplicitSave"
"#,
    )
    .unwrap();
    wait_for("the project's settings read again", || servers() == 1);
    wait_for("the window told", told);

    // removed again: the servers go too
    events.0.lock().clear();
    std::fs::remove_file(project.join(".openidea/settings.toml")).unwrap();
    wait_for("the settings without the file", || servers() == 0);
    wait_for("the window told again", told);

    host.close_project("main");
    runtime.block_on(host.shutdown());
}
