const { spawn } = require("child_process");
const path = require("path");

const child = spawn(process.execPath, [path.join(__dirname, "server.js")], {
  cwd: __dirname,
  detached: true,
  stdio: "ignore",
});
child.unref();
