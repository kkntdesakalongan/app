# Server deployment

A push to main starts the Deploy workflow on the `kknkalongan` self-hosted runner. The workflow builds the pushed commit, applies database migrations, and restarts the API. It seeds the database only on the first deployment. The web app and the PM2 process use the same `/api` prefix. Keep the prefix on requests that nginx sends to the API.

PM2 runs the API as the `ubuntu` user and restores it at boot. Use `ssh kknkalongan 'pm2 status'` to check it and `ssh kknkalongan 'pm2 logs kknkalongan-api'` to read its logs. PostgreSQL, MinIO, and nginx use systemd.

The public app URL is `https://webgis.southneuhof.tech`. Cloudflare Tunnel forwards requests to nginx, which serves the app and proxies the API and signed MinIO requests. The server stores configuration and the initial administrator credentials in `/opt/kknkalongan/app.env`. Keep this file private.

Releases are in `/opt/kknkalongan/releases`. After the API health check passes, the script keeps the active release (`current`) and the last working release (`previous`). It removes older release directories named with a commit SHA and an optional timestamp.

If the health check fails, the script skips cleanup. The failed release can still be active. Its `.deploy-pending` file keeps the next deployment from selecting it for rollback. PostgreSQL and MinIO data stay outside release directories. Maintain separate backups for both.

The runner executes repository code with the `ubuntu` account. Only trusted users should have push access.
