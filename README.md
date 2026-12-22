# Neural Events

**Discrete Asynchronous Autoencoders for Event-Based Vision** · Accepted at ICLR 2027

[Roberto Pellerito](https://senecobis.github.io/), [Daniel Gehrig](https://danielgehrig18.github.io/), [Shintaro Shiba](https://shibashintaro.com/) and [Davide Scaramuzza](https://rpg.ifi.uzh.ch/people_scaramuzza.html)

[**Explore the interactive website**](https://senecobis.github.io/neural-events-website/) · [Paper](https://arxiv.org/pdf/2606.19835) · [BibTeX](static/neural-events.bib) · [Research repository](https://github.com/uzh-rpg/neural_events)

[![A passing car outlined by a Gen1 event camera on the Neural Events project page](static/images/preview.png)](https://senecobis.github.io/neural-events-website/)

An event camera reports changes in brightness at individual pixels. Our encoder maintains a memory for each patch of pixels. When a patch’s learned code changes, the encoder emits a neural event.

The authors are affiliated with the [University of Zurich](https://www.uzh.ch/en.html), the [University of Pennsylvania](https://www.upenn.edu/), [The University of Tokyo](https://www.u-tokyo.ac.jp/en/) and [Keio University](https://www.keio.ac.jp/en/). Hover over an author or focus their name with the keyboard to highlight their university logos.

## Interactive experiments

- [**Point cloud**](https://senecobis.github.io/neural-events-website/#overview) opens on a passing car in Gen1. Rotate the cloud to reveal the time axis, then switch between raw, neural and skipped events. The scene picker includes a cyclist, a city street and three N-Caltech101 objects.
- [**Patch inspector**](https://senecobis.github.io/neural-events-website/#method) follows the selected pixel through the encoder. Step through the recording to see which code wins and why the encoder sends or skips an update.
- [**Detection replay**](https://senecobis.github.io/neural-events-website/#detection) shows two Gen1 drives. Compare three ways of selecting codes and filter predicted boxes by confidence.
- [**EventBind**](https://senecobis.github.io/neural-events-website/#eventbind) compares text matches for eight N-Caltech101 recordings with and without neural features. Try the last two butterflies to see how a change in the recording affects the class rankings.

## Results in the paper

| Experiment | Model | Score | Source |
| --- | --- | ---: | --- |
| [Gen1 detection](https://senecobis.github.io/neural-events-website/#gen1) | TokSwinT-L | 52.8 mAP | [Table 2](https://arxiv.org/pdf/2606.19835v2#page=8) |
| [DSEC detection](https://senecobis.github.io/neural-events-website/#dsec) | TokDAGr-S | 25.0 mAP | [Table 1](https://arxiv.org/pdf/2606.19835v2#page=7) |
| [EvDET200K detection](https://senecobis.github.io/neural-events-website/#evdet200k) | TokMvHeat-Det | 55.5 mAP | [Table 8](https://arxiv.org/pdf/2606.19835v2#page=23) |
| [N-Caltech101 detection](https://senecobis.github.io/neural-events-website/#n-caltech101) | TokSwinT-S | 73.0 mAP | [Table 2](https://arxiv.org/pdf/2606.19835v2#page=8) |
| [N-Caltech101 classification](https://senecobis.github.io/neural-events-website/#classification) | TokEventBind | 95.8% accuracy | [Table 3](https://arxiv.org/pdf/2606.19835v2#page=9) |

The examples illustrate the method using saved outputs from separate runs. The browser applies the code-change rule independently to each 4 × 4 patch in the point cloud. The reported 2.0× rate reduction comes from the Gen1 pretraining study in Table 4a. Each clip displays its own measured counts.

The detection examples distinguish dataset labels from predictions. The EvDET200K viewer can also show a three-component projection of the detector’s 128-channel input.

## Data and models

[Gen1](https://www.prophesee.ai/2020/01/24/prophesee-gen1-automotive-detection-dataset/) · [DSEC-Detection](https://dsec.ifi.uzh.ch/dsec-detection/) · [N-Caltech101](https://doi.org/10.3389/fnins.2015.00437) · [EvDET200K and MvHeat-Det](https://github.com/Event-AHU/OpenEvDET) · [EventBind](https://github.com/jiazhou-garland/EventBind)

## Run locally

Open `index.html` with `static/` beside it. The interactive examples, paper and citation work offline. No build step or model download is required.

GitHub Pages serves the root of the `main` branch. The site includes Geist and JetBrains Mono with their [font licenses](static/fonts/).
