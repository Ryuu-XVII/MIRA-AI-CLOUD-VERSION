#[cfg(target_os = "windows")]
mod companion;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            #[cfg(target_os = "windows")]
            if std::env::args_os().any(|arg| arg == "--core-only") {
                companion::open_console(app.handle());
            } else {
                companion::setup(app)?;
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            #[cfg(target_os = "windows")]
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                use tauri::Emitter;
                let _ = window.emit_to(
                    "companion",
                    "luna-core-stage",
                    serde_json::json!({ "type": "attention", "state": "ready" }),
                );
            }
        });

    #[cfg(target_os = "windows")]
    let builder =
        builder
            .plugin(companion::shortcut_plugin())
            .invoke_handler(tauri::generate_handler![
                companion::load_default_model,
                companion::plan_companion_motion,
                companion::run_companion_motion,
                companion::cancel_companion_motion,
                companion::companion_enabled,
                companion::send_core_stage,
                companion::local_api_token,
            ]);

    builder
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
