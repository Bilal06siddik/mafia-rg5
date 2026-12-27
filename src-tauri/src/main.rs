// The desktop app is a window with the game page. The match itself also runs in the page (src/desktop.js).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;

mod game;
mod microphone;

#[cfg(target_os = "macos")]
mod pointer_lock;

#[cfg(feature = "check")]
#[tauri::command]
fn check_done(app: tauri::AppHandle, ok: bool, log: String) {
    println!("{log}");
    app.exit(if ok { 0 } else { 1 });
}

fn main() {
    let mut context = tauri::generate_context!();
    let game = game::Game::default();
    let built_in = context.set_assets(Box::new(tauri::utils::assets::EmbeddedAssets::new(Default::default(), &[], Default::default())));
    context.set_assets(Box::new(game.assets(built_in)));
    #[allow(unused_mut)]
    let mut updater = tauri_plugin_updater::Builder::new();
    #[cfg(feature = "check")]
    if let Ok(key) = std::env::var("RG5_GAME_KEY") {
        updater = updater.pubkey(key);
    }
    let app = tauri::Builder::default()
        .manage(game)
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(updater.build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            game::start(app.handle());
            let config = &app.config().app.windows[0];
            #[allow(unused_mut)]
            let mut builder = tauri::WebviewWindowBuilder::from_config(app.handle(), config)?;
            #[cfg(feature = "check")]
            {
                let set = |name| std::env::var(name).is_ok();
                builder = builder.initialization_script(if set("RG5_PRESS_BUTTON") {
                    include_str!("../../tests/update-button-check.js")
                } else if set("RG5_GAME_ENDPOINT") {
                    include_str!("../../tests/update-check.js")
                } else {
                    include_str!("../../tests/app-check.js")
                });
            }
            let window = builder.build()?;
            #[cfg(target_os = "macos")]
            window.with_webview(|webview| unsafe { pointer_lock::allow(webview.inner().cast()) })?;
            #[cfg(windows)]
            window.with_webview(|webview| { let _ = microphone::allow(&webview.controller()); })?;
            let _ = window;
            Ok(())
        });
    #[cfg(not(feature = "check"))]
    let app = app.invoke_handler(tauri::generate_handler![game::new_game, game::look_for_game, game::use_new_game, microphone::open_mic_settings]);
    #[cfg(feature = "check")]
    let app = app.invoke_handler(tauri::generate_handler![game::new_game, game::look_for_game, game::use_new_game, microphone::open_mic_settings, check_done]);
    app.run(context).expect("the app could not start");
}
