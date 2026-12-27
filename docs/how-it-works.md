# How it works

[← Back to the README](../README.md)

## The parts

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/architecture-dark.png">
  <img src="assets/architecture-light.png" alt="Architecture: popup, setup page and shortcuts talk to the background worker, which injects filler.js and session.js into the application tab and reads the profile from chrome.storage.local" width="100%">
</picture>

## Filling a form

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/pipeline-dark.png">
  <img src="assets/pipeline-light.png" alt="Fill pipeline: detect, understand, match, fill, review" width="100%">
</picture>

<p align="center"><sub>“Match” is where rules and model work together: they agree → fill, they disagree → amber. Work authorization, sponsorship, age, salary and diversity questions are never filled on the model's word alone.</sub></p>

## Auto-apply

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/autoflow-dark.png">
  <img src="assets/autoflow-light.png" alt="Auto-apply flow: start, fill, next step, loop; new page on same site or job platform keeps filling, otherwise asks first; stops on Stop, tab close or 3 hours idle" width="100%">
</picture>

<details>
<summary><b>The same flow as a Mermaid diagram</b></summary>

```mermaid
flowchart LR
    A([Start auto-apply]) --> B[Fill new fields]
    B --> C{New step or block?}
    C -- yes --> B
    C -- page changes --> D{Same site or<br/>known job platform?}
    D -- yes --> B
    D -- no --> E[Pause until you approve<br/>the site in the popup]
    E -- you approve --> B
    B -. Stop / close tab / 3h idle .-> F([Session ends])
```

</details>

<sub>All diagrams are drawn with the Canvas 2D API in [`diagrams/diagrams.html`](diagrams/diagrams.html). Run `npm run diagrams` to re-render them.</sub>
