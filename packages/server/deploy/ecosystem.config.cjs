// For pm2 on the server. Copy it into the folder of the deployment; the first deployment starts the app with it.
const folder = "/home/openpatch/projects/codebude"; // the same as DEPLOY_PATH
module.exports = {
  apps: [{
    name: "codebude",
    cwd: folder + "/current",
    script: "src/main.js",
    // one process: SQLite is written by one
    instances: 1,
    exec_mode: "fork",
    // it ends requests and closes the database first
    kill_timeout: 8000,
    env: {
      NODE_ENV: "production",
      NODE_NO_WARNINGS: "1",
      CODEBUDE_HOST: "127.0.0.1",
      CODEBUDE_PORT: "3200", // the same as in nginx.conf
      CODEBUDE_DATA: folder + "/data",
      CODEBUDE_PROXY: "true",
    },
  }],
};
