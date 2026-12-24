// The desktop app is a window with the game page. The match itself also runs in the page (src/desktop.js).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

#[cfg(target_os = "macos")]
mod pointer_lock;

#[cfg(feature = "check")]
#[tauri::command]
fn check_done(app: tauri::AppHandle, ok: bool, log: String) {
    println!("{log}");
    app.exit(if ok { 0 } else { 1 });
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            let config = &app.config().app.windows[0];
            #[allow(unused_mut)]
            let mut builder = tauri::WebviewWindowBuilder::from_config(app.handle(), config)?;
            #[cfg(feature = "check")]
            {
                builder = builder.initialization_script(include_str!("../../tests/app-check.js"));
            }
            let window = builder.build()?;
            #[cfg(target_os = "macos")]
            window.with_webview(|webview| unsafe { pointer_lock::allow(webview.inner().cast()) })?;
            let _ = window;
            Ok(())
        });
    #[cfg(feature = "check")]
    let app = app.invoke_handler(tauri::generate_handler![check_done]);
    app.run(tauri::generate_context!()).expect("the app could not start");
}
