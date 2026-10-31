<script>
  import svelteLogo from './assets/svelte.svg'
  import viteLogo from './assets/vite.svg'
  import heroImg from './assets/hero.png'
  import Counter from './lib/Counter.svelte'
  import Spacer from './lib/Spacer.svelte'
  import Button from './lib/Button.svelte'
  import LinePlot from './lib/LinePlot.svelte'
  import { documentationLinks, socialMediaLinks } from './links'
  import { getLloomData } from './lib/lloom-data-parser.svelte'

  const d = Array.from({length: 100}, (_, n) => Math.sin(n/(2*Math.PI)));
  $inspect(d);
  $inspect(getLloomData());

</script>

<section>
  <LinePlot data={d}/>
</section>

<section id="center">
  <div class="hero">
    <img src={heroImg} class="base" width="170" height="179" alt="" />
    <img src={svelteLogo} class="framework" alt="Svelte logo" />
    <img src={viteLogo} class="vite" alt="Vite logo" />
  </div>
  <div>
    <h1>Get started</h1>
    <p>Edit <code>src/App.svelte</code> and save to test <code>HMR</code></p>
  </div>
  <Counter />
</section>

<div class="ticks"></div>

<section id="next-steps">
  <div id="docs">
    <svg class="icon" role="presentation" aria-hidden="true">
      <use href="/icons.svg#documentation-icon"></use>
    </svg>
    <h2>Documentation</h2>
    <p>Your questions, answered</p>
    <ul>
    
      {#each documentationLinks as documentationLink}
        <li>
          <Button {...documentationLink}/>
        </li>
      {/each}
    </ul>
  </div>
  <div id="social">
    <svg class="icon" role="presentation" aria-hidden="true">
      <use href="/icons.svg#social-icon"></use>
    </svg>
    <h2>Connect with us</h2>
    <p>Join the Vite community</p>
    <ul>
      {#each socialMediaLinks as socialMediaLink}
        <li>
          <Button {...socialMediaLink}/>
        </li>
      {/each}
    </ul>
  </div>
</section>

<div class="ticks"></div>
<Spacer height={`${margin}px`}/>
