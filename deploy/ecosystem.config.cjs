const origin = 'https://kalongan.southneuhof.tech'

module.exports = {
  apps: [{
    name: 'kknkalongan-api',
    env: { API_BASE_PATH: '/api', APP_ORIGIN: origin, BETTER_AUTH_URL: origin },
    cwd: '/opt/kknkalongan/current/apps/api',
    script: '/opt/kknkalongan/current/apps/api/dist/server.mjs',
    interpreter: '/usr/local/bin/node',
    node_args: ['--env-file=/opt/kknkalongan/app.env'],
  }],
}
