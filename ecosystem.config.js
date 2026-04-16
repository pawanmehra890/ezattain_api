module.exports = {
  apps: [
    {
      name: 'shelterly-api',
      script: 'node',
      args: '--enable-source-maps dist/main.js',
      cwd: '/www/wwwroot/api.ezattain.com/ezattain_api',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      max_memory_restart: '800M',
      env_production: {
        NODE_ENV: 'production',
        PORT: 3003,
      },
      // Logging
      out_file: '/tmp/shelterly_api.log',
      error_file: '/tmp/shelterly_api_error.log',
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
      // Restart policy
      autorestart: true,
      restart_delay: 3000,
      max_restarts: 10,
      min_uptime: '10s',
    },
  ],
};
