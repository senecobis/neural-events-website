# Neural Events

**Discrete Asynchronous Autoencoders for Event-Based Vision**

[Roberto Pellerito](https://senecobis.github.io/), [Daniel Gehrig](https://danielgehrig18.github.io/), [Shintaro Shiba](https://shibashintaro.com/) and [Davide Scaramuzza](https://rpg.ifi.uzh.ch/people_scaramuzza.html)

[**Explore the interactive website**](https://senecobis.github.io/neural-events/) · [Paper](https://arxiv.org/abs/2606.19835) · [BibTeX](static/neural-events.bib) · [Research code](https://github.com/uzh-rpg/neural_events)

[![Neural Events project page with a butterfly captured by an event camera](static/images/preview.png)](https://senecobis.github.io/neural-events/)

An event camera reports a change in brightness at a single pixel. The encoder maintains a memory for each patch of pixels. A change in the learned code for a patch triggers a neural event.

## Explore the demos

- **Point cloud** — Rotate the butterfly, motorbike or helicopter and switch between raw, neural and skipped events. The cube reveals the time axis.
- **Patch inspector** — Select a point and choose **Inspect patch**. Step through successive events to see how the top three code scores change and why an update is emitted or skipped.
- **Object detection** — Replay two street scenes, switch between three code selection policies and adjust the confidence threshold.
- **Results** — Explore detection and classification results from the paper on Gen1, DSEC and N-Caltech101.

The browser uses precomputed encoder scores and detector predictions. It evaluates the trigger rule locally for each patch. The [N-Caltech101](https://doi.org/10.3389/fnins.2015.00437) clips use deterministic assignments and 4 × 4 pixel patches. The 2.0× event rate reduction reported in the paper is from the [Gen1](https://www.prophesee.ai/2020/01/24/prophesee-gen1-automotive-detection-dataset/) training study. Each interactive clip shows its own measured counts.

## Run locally

Open `index.html` with `static/` beside it. The demos, paper and citation work offline. No build step is needed.

GitHub Pages serves the root of the `main` branch. The site includes Geist and JetBrains Mono with their [font licenses](static/fonts/).
