module.exports = {
  apps: [
    {
      name: "temper-web",
      cwd: "./apps/web",
      script: "node_modules/.bin/next",
      args: "start -H 127.0.0.1 -p 3000",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "900M",
      env: {
        NODE_ENV: "production",
        PORT: "3000",
      },
    },
    {
      name: "temper-worker",
      cwd: "./apps/worker",
      script: "dist/index.js",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "512M",
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
