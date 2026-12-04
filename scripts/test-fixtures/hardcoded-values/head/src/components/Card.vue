<template>
  <section class="hero">
    <h1 class="title" style="color: #e8eaed">標題</h1>
    <a href="#feed" class="link">看動態</a>
    <p>見 issue #123，實體字元 &#123;</p>
    <button :style="{ background: '#1a73e8' }" class="btn transition-all">送出</button>
    <div class="cover w-screen min-h-screen"></div>
    <!-- 舊色 <span style="color: #ff00ff"> 留著備查 -->
    <span style="color: currentColor; background: transparent; border-color: inherit">x</span>
    <img :src="logo" alt="" />
  </section>
</template>

<script setup>
// 圖表配色交給 chart 套件
const chartColors = ['#4285f4', '#db4437'];
const logo = '/img/logo.png';
</script>

<style scoped lang="scss">
/* 舊寫法 color: #000000; 只是註解 */
// 行註解 color: #111111;
.hero {
  min-height: 100vh;
  background: linear-gradient(#ffffff, hsl(210 20% 98%));
  color: var(--c-text, #202124);
  font-family: "Noto Sans TC", sans-serif;
  transition: all 0.3s ease;
}
.title { font-family: var(--font-body); color: var(--c-text); }
.full { width: 100vw; max-width: 100vw; }
.fill { height: 100vh; height: 100dvh; }
.badge { background: oklch(70% 0.1 150); border: 1px solid rgb(0 0 0 / 12%); }
.link:hover #feed { color: inherit; }
$card-accent: #ff6600;
@font-face { font-family: "Brand"; src: url(/f.woff2); }
.icon { fill: url(#grad); }
</style>
