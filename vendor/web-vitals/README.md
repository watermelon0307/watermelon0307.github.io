# web-vitals

The source is Google's [web-vitals](https://github.com/GoogleChrome/web-vitals) v6.2.3, licensed under Apache 2.0.
The npm package was retrieved with `npm pack --ignore-scripts web-vitals@6.2.3`.
SHA-256 of the package is `0345c05eceae57e921485b0696ab979ef559f3c3dda56abad6ad8145e399a262`.
SHA-256 of the upstream `dist/web-vitals.js` is `bdf421fcbd62c2572c8b09096572262496e2bc54289bcae80c9fe94f6ca6769d`.

`web-vitals.js` keeps the upstream measurement logic, with the export list
and source map reference replaced by a factory returning `onCLS`, `onINP` and
`onLCP`. This lets the host clean up all listeners and observers on opt-out.
Do not reuse the minified export names across upgrades without checking them.
The library is self-hosted and does not send measurements anywhere.
