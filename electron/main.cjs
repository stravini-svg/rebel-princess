const { app, BrowserWindow } = require("electron");
const path = require("path");
const { spawn } = require("child_process");

let mainWindow = null;
let serverProcess = null;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForServer(url, attempts = 40, delay = 500) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status < 500) {
        return true;
      }
    } catch (e) {
      // servidor ainda não respondeu
    }
    await wait(delay);
  }
  return false;
}

function startServer() {
  const projectRoot = path.join(__dirname, "..");

  if (process.platform === "win32") {
    serverProcess = spawn("cmd.exe", ["/c", "npx tsx server/index.ts"], {
      cwd: projectRoot,
      env: {
        ...process.env,
        PORT: "5000"
      },
      stdio: "inherit"
    });
  } else {
    serverProcess = spawn("npx", ["tsx", "server/index.ts"], {
      cwd: projectRoot,
      env: {
        ...process.env,
        PORT: "5000"
      },
      stdio: "inherit"
    });
  }

  serverProcess.on("error", (err) => {
    console.error("Erro ao iniciar servidor:", err);
  });

  serverProcess.on("exit", (code) => {
    console.log(`Servidor encerrado com código ${code}`);
    serverProcess = null;
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    autoHideMenuBar: true,
    backgroundColor: "#f5f7fb",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

async function bootApp() {
  try {
    startServer();

    const ok = await waitForServer("http://127.0.0.1:5000", 50, 500);

    createWindow();

    if (ok) {
      await mainWindow.loadURL("http://127.0.0.1:5000");
    } else {
      await mainWindow.loadURL(
        "data:text/html;charset=UTF-8," +
          encodeURIComponent(`
            <html>
              <body style="font-family:Segoe UI,Arial,sans-serif;padding:30px;background:#f5f7fb;color:#1e2b3c;">
                <h2>Não foi possível iniciar o jogo</h2>
                <p>O servidor interno não respondeu na porta 5000.</p>
                <p>Feche esta janela e tente novamente.</p>
              </body>
            </html>
          `)
      );
    }
  } catch (err) {
    console.error("Erro no boot do app:", err);

    createWindow();
    await mainWindow.loadURL(
      "data:text/html;charset=UTF-8," +
        encodeURIComponent(`
          <html>
            <body style="font-family:Segoe UI,Arial,sans-serif;padding:30px;background:#f5f7fb;color:#1e2b3c;">
              <h2>Erro ao iniciar o aplicativo</h2>
              <pre style="white-space:pre-wrap;background:#fff;border:1px solid #ddd;padding:12px;border-radius:8px;">${String(err)}</pre>
            </body>
          </html>
        `)
    );
  }
}

function killServer() {
  if (serverProcess) {
    try {
      serverProcess.kill();
    } catch (e) {
      console.error("Erro ao encerrar servidor:", e);
    }
    serverProcess = null;
  }
}

app.whenReady().then(async () => {
  await bootApp();

  app.on("activate", async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await bootApp();
    }
  });
});

app.on("window-all-closed", () => {
  killServer();

  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  killServer();
});