<h1 align="center">Chaimu</h1>

<div align="center">

Chaimu синхронизирует внешнее аудио с видео.

[![NPM version][npm-image]][npm-url]
[![Build status][ci-image]][ci-url]
[![Downloads][jsdelivr-image]][jsdelivr-url]
[![en][readme-en-url]](README.md)
[![ru][readme-ru-url]](README-RU.md)

</div>

[npm-image]: https://img.shields.io/npm/v/chaimu?style=flat-square
[npm-url]: https://npmjs.org/package/chaimu
[jsdelivr-image]: https://img.shields.io/jsdelivr/npm/hm/chaimu?style=flat-square
[jsdelivr-url]: https://www.jsdelivr.com/package/npm/chaimu
[ci-image]: https://img.shields.io/github/actions/workflow/status/ilyhalight/chaimu/build.yml?branch=master&style=flat-square
[ci-url]: https://github.com/ilyhalight/chaimu/actions/workflows/build.yml
[readme-ru-url]: https://img.shields.io/badge/%D1%8F%D0%B7%D1%8B%D0%BA-%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9%20%F0%9F%87%B7%F0%9F%87%BA-white
[readme-en-url]: https://img.shields.io/badge/lang-English%20%F0%9F%87%AC%F0%9F%87%A7-white

<img src="./images/demo.png" style="width:100%">

## Использование

```js
import Chaimu from "chaimu";

const videoEl = document.querySelector("video");
const chaimu = new Chaimu({
  url: "https://s3.toil.cc/vot/translated.mp3",
  video: videoEl,
});
await chaimu.init();
```

Этот код связывает внешнюю аудиодорожку с видео. Воспроизведение, перемотка и изменение скорости синхронизируются с видеоэлементом.

Если браузер поддерживает Web Audio API, Chaimu выбирает `ChaimuPlayer`. В остальных случаях используется `AudioPlayer`. Чтобы всегда использовать `AudioPlayer`, укажите `preferAudio`:

```js
const chaimu = new Chaimu({
  url: "https://s3.toil.cc/vot/translated.mp3",
  video: videoEl,
  preferAudio: true,
});
await chaimu.init();
```

Чтобы воспроизводить звук напрямую без AudioContext, задайте `nativeOutput: true`. Этот параметр подразумевает `preferAudio`. Для усиления звука в `AudioPlayer` вызовите `await chaimu.player.setNativeOutput(false)`. При возврате к прямому выводу через `true` плеер заменит аудиоэлемент и ограничит громкость единицей.

Начальный `url` указывать необязательно. Chaimu можно инициализировать без аудиодорожки и добавить её позже:

```js
const chaimu = new Chaimu({ video: videoEl });
await chaimu.init();

chaimu.player.src = "https://s3.toil.cc/vot/translated.mp3";
```

При смене видеоэлемента используйте `replaceVideo()`. Текущий плеер, аудиодорожка, громкость и `AudioContext` при этом сохранятся:

```js
await chaimu.replaceVideo(nextVideoEl);
```

Когда Chaimu больше не нужен, вызовите `destroy()`. После этого экземпляр нельзя использовать повторно:

```js
await chaimu.destroy();
```

## Демо

[Demo](https://chaimu.toil.cc/)

Чтобы запустить демо из текущего репозитория:

```bash
bun run demo
```

Затем откройте `http://127.0.0.1:4174`.

## Установка

Установка с помощью Bun:

```bash
bun add chaimu
```

Установка с помощью NPM:

```bash
npm install chaimu
```

## Сборка

Чтобы собрать, у вас должно быть:

- [Bun](https://bun.sh/)

Не забудьте установить зависимости:

```bash
bun install
```

Запустите сборку:

```bash
bun run build:bun
```
