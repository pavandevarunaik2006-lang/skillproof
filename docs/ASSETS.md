# Assets and credits

Every font, image, model and sound used by SkillProof, with its licence. Add a row before committing any new asset.

| Asset | Where used | Source | Licence |
| --- | --- | --- | --- |
| IBM Plex Sans (font) | Interface text | [@fontsource/ibm-plex-sans](https://fontsource.org/fonts/ibm-plex-sans), designed by Mike Abbink with Bold Monday for IBM | SIL Open Font License 1.1 |
| IBM Plex Mono (font) | Code, paths and measurements | [@fontsource/ibm-plex-mono](https://fontsource.org/fonts/ibm-plex-mono) | SIL Open Font License 1.1 |
| Source Serif 4 (font) | Record and page headings on the public site | [@fontsource-variable/source-serif-4](https://fontsource.org/fonts/source-serif-4), designed by Frank Grießhammer for Adobe | SIL Open Font License 1.1 |
| Lucide icons (library) | Interface icons | [npm `lucide-react`](https://lucide.dev/) | ISC |
| Logo mark (evidence ladder bars) | Header, footer | Inline SVG written for this project | Project's own |
| Cytoscape.js 3 (library) | SkillGraph drawing (`/app/skills`) | [npm `cytoscape`](https://js.cytoscape.org/) | MIT |

No 3D models, stock images or third-party logos are used.

## Software inside the sandbox runner images

| Software | Where used | Source | Licence |
| --- | --- | --- | --- |
| JUnit Platform Console Standalone 1.11.4 | Java modify tasks (`sandbox-runner/images/java`) | Maven Central, downloaded at image build | Eclipse Public License 2.0 |
| pytest 8 | Python modify tasks (`sandbox-runner/images/python`) | PyPI, installed at image build | MIT |
