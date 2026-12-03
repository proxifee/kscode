//! A remote window's server gets the desktop's plugin languages as JSON (`sync_plugin_languages`),
//! written by the same types: their indentation has to read back.
use ide_language::LanguageConfig;

#[test]
fn a_plugin_language_with_indentation_survives_the_trip_to_a_remote_server() {
    let toml_text = "id = \"typoscript\"\nname = \"TypoScript\"\nindent = { tab-size = 2, insert-spaces = true }\n";
    let language: LanguageConfig = toml::from_str(toml_text).unwrap();
    let json = serde_json::to_string(&language).unwrap();
    let back: LanguageConfig = serde_json::from_str(&json).unwrap_or_else(|e| panic!("{e}: {json}"));
    let indent = back.indent.unwrap();
    assert_eq!((indent.tab_size, indent.insert_spaces), (2, true));
}
