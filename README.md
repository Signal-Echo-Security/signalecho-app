# Signal Echo personal app

React, Vite and Tailwind CSS foundation for the personal Signal Echo website. This is the first reviewable delivery. The first page supports the Harbor Lens locale set and opens official Spanish guidance. The signed-in and scam-check flows are planned in the [full specification](https://github.com/Signal-Echo-Security/hub-signalecho/blob/develop/SPECS-FULL-SIGNAL-ECHO.md).

After assembling the hub checkout and building its contracts library:

```sh
yarn install --immutable
yarn build
yarn dev
```

Preview German with /?lang=de-DE, Spanish with /?lang=es-ES, or an RTL locale with /?lang=ar. The private reporting form stays in browser memory and prints a Spanish-language draft. The menu links to the example message check, the draft, the community and the official channels. The standalone preview uses a labeled example for community review. Android packaging with Tauri follows review of the web foundation.

Run the app with the API configured for synthetic data to exercise the actual community flow:

```sh
SIGNAL_ECHO_DEV_API_ORIGIN=http://127.0.0.1:3100 VITE_SIGNAL_ECHO_COMMUNITY_LIVE=true yarn dev
```

In the deployed web app, set `VITE_SIGNAL_ECHO_COMMUNITY_LIVE=true` at build time and serve `/v1/community` through the same HTTPS origin. The privacy notice follows this setting. The private draft stays in the browser. Sending a community warning submits its category, summary and a random identifier for retries without session credentials. Reviewed alerts have stable links suitable for sharing.

## Browser checks

Run `yarn test:coverage` for component journeys in preview and connected modes with synthetic responses. The four coverage metrics must reach 100% across all tracked source files. For the built preview, run `yarn build`, `yarn playwright install chromium` and `yarn test:e2e`. The browser test uses loopback only, blocks outgoing requests and checks the print layout and private draft lifetime.

Pull requests run the same checks as protected pushes. Only protected pushes to `develop` upload `lcov.info` in the `sonarqube-lcov` artifact.

## License

Signal Echo source code is licensed under [Apache-2.0](./LICENSE). Third-party components and assets retain their applicable terms.
