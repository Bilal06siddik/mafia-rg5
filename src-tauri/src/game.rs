// The game files (the web page and everything it loads) change far more often than the app around them, so installed apps fetch them
// on their own: a new game version needs no new installer. The app starts with the newest game it has, looks for a newer one while
// it runs, and keeps it for the next start. Only files signed with this project's key are used, and the signature names the
// version, so an older game cannot be passed off as a new one. .github/workflows/release.yml publishes game.json, game.tar.gz, and
// game-small.tar.gz, which leaves out the models and sounds that are already inside the app (tools/small-game.mjs).
use sha2::{Digest, Sha256};
use std::{borrow::Cow, collections::{HashMap, HashSet}, fs, io::Read, path::PathBuf, sync::{Arc, Mutex, OnceLock, RwLock}, time::Duration};
use tauri::{App, AppHandle, async_runtime, Assets, Emitter, Manager, Wry, utils::assets::{AssetKey, AssetsIter, CspHash}};
use tauri_plugin_updater::{Update, UpdaterExt};

const ENDPOINT: &str = "https://github.com/Bilal06siddik/mafia-rg5/releases/latest/download/game.json";
const FULL: &str = "game";
const SMALL: &str = "game-small";
const LOOK_AGAIN: Duration = Duration::from_secs(15 * 60);
const NO_ANSWER: Duration = Duration::from_secs(30); // a silent connection must not block the next look

struct Files {
    version: String,
    files: HashMap<String, Vec<u8>>,
    from_app: HashSet<String>, // not downloaded: the same as in the app
}

#[derive(Default)]
pub struct Game {
    shown: Arc<RwLock<Option<Files>>>, // None: the files built into the app
    ready: Mutex<Option<Files>>,       // newer, waiting until the page is loaded again
    built_in: OnceLock<Arc<dyn Assets<Wry>>>,
    looking: async_runtime::Mutex<()>, // one look at a time: the button and the clock share a download
}

/// What the window loads: the downloaded game if there is one, otherwise the built-in files.
pub struct GameAssets {
    shown: Arc<RwLock<Option<Files>>>,
    built_in: Arc<dyn Assets<Wry>>,
}

impl Assets<Wry> for GameAssets {
    fn setup(&self, app: &App<Wry>) {
        self.built_in.setup(app);
    }
    fn get(&self, key: &AssetKey) -> Option<Cow<'_, [u8]>> {
        match &*self.shown.read().unwrap() {
            Some(game) if game.from_app.contains(key.as_ref()) => self.built_in.get(key),
            Some(game) => game.files.get(key.as_ref()).cloned().map(Cow::Owned), // never a file the new game does not know
            None => self.built_in.get(key),
        }
    }
    fn iter(&self) -> Box<AssetsIter<'_>> {
        self.built_in.iter()
    }
    fn csp_hashes(&self, html_path: &AssetKey) -> Box<dyn Iterator<Item = CspHash<'_>> + '_> {
        self.built_in.csp_hashes(html_path)
    }
}

/// Settings that only the check build listens to (tests/update-check.mjs).
fn check_setting(_name: &str) -> Option<String> {
    #[cfg(feature = "check")]
    return std::env::var(_name).ok();
    #[cfg(not(feature = "check"))]
    None
}

/// Says in the check build how far a look is, and when.
fn trace(_what: &str) {
    #[cfg(feature = "check")]
    {
        static START: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
        eprintln!("[{:.2}s] {_what}", START.get_or_init(std::time::Instant::now).elapsed().as_secs_f32());
    }
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    match check_setting("RG5_GAME_FOLDER") {
        Some(path) => Ok(path.into()),
        None => app.path().app_local_data_dir().map(|dir| dir.join("game")).map_err(|e| e.to_string()),
    }
}

/// The updater plugin does the download and the signature. It is asked for "game" or
/// "game-small" instead of an installer for this system.
fn updater(app: &AppHandle, newer_than: &str, kind: &str) -> Result<tauri_plugin_updater::Updater, String> {
    let have = newer_than.parse().map_err(|_| "this game has no proper version")?;
    let endpoint = check_setting("RG5_GAME_ENDPOINT").unwrap_or(ENDPOINT.into()).parse().map_err(|_| "bad address")?;
    let mut builder = app.updater_builder().target(kind).version_comparator(move |_, new| new.version > have);
    builder = builder.configure_client(|client| client.connect_timeout(NO_ANSWER).read_timeout(NO_ANSWER));
    builder = builder.endpoints(vec![endpoint]).map_err(|e| e.to_string())?;
    if let Some(key) = check_setting("RG5_GAME_KEY") {
        builder = builder.pubkey(key);
    }
    builder.build().map_err(|e| e.to_string())
}

/// A game may need something that only a newer app has. Such an app comes with that game built in.
fn fits(app: &AppHandle, update: &Update) -> bool {
    let needs = update.raw_json["app"].as_str().and_then(|v| v.parse().ok());
    needs.is_some_and(|needs| app.package_info().version >= needs)
}

fn unpack(app: &AppHandle, version: &str, bytes: &[u8]) -> Result<Files, String> {
    let mut files = HashMap::new();
    let mut archive = tar::Archive::new(flate2::read::GzDecoder::new(bytes));
    for entry in archive.entries().map_err(|e| e.to_string())? {
        let mut entry = entry.map_err(|e| e.to_string())?;
        if entry.header().entry_type().is_file() {
            let name = entry.path().map_err(|e| e.to_string())?.to_string_lossy().replace('\\', "/");
            let mut data = Vec::new();
            entry.read_to_end(&mut data).map_err(|e| e.to_string())?;
            files.insert(format!("/{}", name.trim_start_matches("./")), data);
        }
    }
    if !files.contains_key("/index.html") {
        return Err("the download has no page in it".into());
    }
    let mut from_app = HashSet::new();
    if let Some(list) = files.remove("/from-app.json") {
        let list: HashMap<String, String> = serde_json::from_slice(&list).map_err(|e| e.to_string())?;
        let game = app.state::<Game>();
        let built_in = game.built_in.get().ok_or("the app's own files are not there yet")?;
        for (name, hash) in list {
            let same = built_in.get(&AssetKey::from(name.as_str())).is_some_and(|data| {
                Sha256::digest(&data).iter().map(|b| format!("{b:02x}")).collect::<String>() == hash
            });
            if !same {
                return Err(format!("the app has another {name}"));
            }
            from_app.insert(name);
        }
    }
    Ok(Files { version: version.into(), files, from_app })
}

fn built_in_version() -> String {
    let package: serde_json::Value = serde_json::from_str(include_str!("../../package.json")).unwrap_or_default();
    package["version"].as_str().unwrap_or("0.0.0").into()
}

/// The game kept from an earlier run, unless the app itself came with the same or a newer one.
fn kept(app: &AppHandle) -> Result<Option<Files>, String> {
    let folder = folder(app)?;
    let Ok(about) = fs::read(folder.join("game.json")) else { return Ok(None) };
    let about: serde_json::Value = serde_json::from_slice(&about).map_err(|e| e.to_string())?;
    let kind = about["kept"].as_str().unwrap_or(FULL).to_string();
    let Some(update) = updater(app, &built_in_version(), &kind)?.restore_update(about).map_err(|e| e.to_string())? else { return Ok(None) };
    if !fits(app, &update) {
        return Ok(None);
    }
    let bytes = fs::read(folder.join("game.tar.gz")).map_err(|e| e.to_string())?;
    update.verify(&bytes).map_err(|e| e.to_string())?;
    unpack(app, &update.version, &bytes).map(Some)
}

/// How far the download is, for the bar on the start screen (src/window.js). Sent once for every percent.
#[derive(Clone, serde::Serialize)]
struct Progress<'a> {
    version: &'a str,
    got: u64,
    total: u64,
}

async fn look(app: &AppHandle) -> Result<(), String> {
    let game = app.state::<Game>();
    trace("look: waiting for my turn");
    let _one = game.looking.lock().await;
    trace("look: asking what is new");
    let version = |files: &Option<Files>| files.as_ref().map(|f| f.version.clone());
    let have = version(&game.ready.lock().unwrap()).or_else(|| version(&game.shown.read().unwrap())).unwrap_or_else(built_in_version);
    let Some(found) = updater(app, &have, FULL)?.check().await.map_err(|e| e.to_string())? else { return Ok(()) };
    if found.raw_json["platforms"][SMALL].is_object() {
        match fetch(app, &have, SMALL, found.raw_json.clone()).await {
            Err(Trouble::File(e)) => eprintln!("the small download is no use, so the full one: {e}"),
            Err(Trouble::Connection(e)) => return Err(e), // the full one would only take longer
            Ok(()) => return Ok(()),
        }
    }
    fetch(app, &have, FULL, found.raw_json).await.map_err(|(Trouble::File(e) | Trouble::Connection(e))| e)
}

enum Trouble {
    Connection(String),
    File(String),
}

impl From<String> for Trouble {
    fn from(e: String) -> Self {
        Trouble::File(e)
    }
}

async fn fetch(app: &AppHandle, have: &str, kind: &str, mut about: serde_json::Value) -> Result<(), Trouble> {
    about["kept"] = kind.into();
    // The same answer again, but now the signature must name the version.
    let Some(update) = updater(app, have, kind)?.restore_update(about).map_err(|e| e.to_string())? else { return Ok(()) };
    if !fits(app, &update) {
        return Ok(());
    }
    trace(&format!("look: downloading {kind}"));
    let (mut got, mut shown) = (0, None);
    let progress = |chunk: usize, total: Option<u64>| {
        got += chunk as u64;
        let total = total.unwrap_or(0);
        let percent = (got * 100).checked_div(total);
        if shown.is_none() || percent != shown {
            shown = percent;
            trace(&format!("look: {got} of {total}"));
            let _ = app.emit("game-progress", Progress { version: &update.version, got, total });
        }
    };
    let bytes = update.download(progress, || {}).await.map_err(|e| {
        let _ = app.emit("game-failed", ()); // takes the bar away
        match e {
            tauri_plugin_updater::Error::Reqwest(_) => Trouble::Connection(e.to_string()),
            _ => Trouble::File(e.to_string()),
        }
    })?;
    trace("look: downloaded and verified");
    let files = unpack(app, &update.version, &bytes)?;
    trace("look: unpacked");
    // If this stops halfway, the two files do not match, and the next start ignores them and looks again.
    let folder = folder(app)?;
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    fs::write(folder.join("game.tar.gz"), &bytes).map_err(|e| e.to_string())?;
    fs::write(folder.join("game.json"), update.raw_json.to_string()).map_err(|e| e.to_string())?;
    *app.state::<Game>().ready.lock().unwrap() = Some(files);
    trace("look: kept");
    Ok(app.emit("game-ready", &update.version).map_err(|e| e.to_string())?)
}

/// Call before the window opens.
pub fn start(app: &AppHandle) {
    if tauri::is_dev() || (cfg!(feature = "check") && check_setting("RG5_GAME_ENDPOINT").is_none()) {
        return;
    }
    match kept(app) {
        Ok(files) => *app.state::<Game>().shown.write().unwrap() = files,
        Err(e) => eprintln!("the kept game is not used: {e}"),
    }
    // This does not depend on the page, so a game version that does not even start still gets replaced by the next one.
    let app = app.clone();
    std::thread::spawn(move || loop {
        if let Err(e) = tauri::async_runtime::block_on(look(&app)) {
            eprintln!("no new game: {e}");
        }
        std::thread::sleep(LOOK_AGAIN);
    });
}

impl Game {
    pub fn assets(&self, built_in: Box<dyn Assets<Wry>>) -> GameAssets {
        let built_in: Arc<dyn Assets<Wry>> = built_in.into();
        let _ = self.built_in.set(built_in.clone());
        GameAssets { shown: self.shown.clone(), built_in }
    }
}

/// The version that is downloaded and waiting, if any.
#[tauri::command]
pub fn new_game(game: tauri::State<Game>) -> Option<String> {
    game.ready.lock().unwrap().as_ref().map(|files| files.version.clone())
}

/// The "Check for updates" button: looks right now, downloads what is new, and returns the version that is waiting, if any.
#[tauri::command]
pub async fn look_for_game(app: AppHandle) -> Result<Option<String>, String> {
    look(&app).await?;
    Ok(new_game(app.state()))
}

/// Switches to the waiting version. The page has to load itself again right after this.
#[tauri::command]
pub fn use_new_game(game: tauri::State<Game>) {
    if let Some(files) = game.ready.lock().unwrap().take() {
        *game.shown.write().unwrap() = Some(files);
    }
}
