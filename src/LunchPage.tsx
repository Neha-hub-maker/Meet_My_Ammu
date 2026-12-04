import { useEffect, useRef } from 'react';
import { FINAL_LUNCH_FRAME, FRAME_HEIGHT, FRAME_WIDTH, lunchFrameUrl, playLunchOnScroll } from './lunchPlayback';

const meals = [
  {
    name: 'Warm rice plate',
    description: 'Golden rice with fresh herbs, red chilli, and a squeeze of lime.',
    image: lunchFrameUrl(0),
  },
  {
    name: 'Paneer & paratha',
    description: 'Creamy paneer curry with soft, flaky paratha for scooping.',
    image: lunchFrameUrl(FINAL_LUNCH_FRAME),
  },
];

export function LunchPage() {
  const storyRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const story = storyRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (story && stage && canvas) return playLunchOnScroll(story, stage, canvas);
  }, []);

  return (
    <main>
      <section className="lunch-story" ref={storyRef}>
        <div className="hero-stage" ref={stageRef}>
          <div className="hero-header shell">
            <span className="wordmark">Meet_My_Ammu</span>
          </div>

          <div className="hero-layout shell">
            <div className="hero-copy">
              <h1>Lunch feels<br className="desktop-break" /> like <em>home.</em></h1>
              <p>Home-cooked lunches from Ammu’s kitchen.</p>
              <a className="menu-link" href="#todays-menu">
                See today’s menu <span className="down-arrow" aria-hidden="true" />
              </a>
              <div className="scroll-cue" aria-hidden="true">
                <span className="scroll-cue-icon"><span className="down-arrow" /></span> Scroll to explore
              </div>
            </div>

            <div className="hero-photo">
              <img
                src={lunchFrameUrl(0)}
                width={FRAME_WIDTH}
                height={FRAME_HEIGHT}
                alt="A plate of warm rice with herbs and red chilli"
                fetchPriority="high"
                onError={({ currentTarget }) => {
                  if (currentTarget.getAttribute('src') === lunchFrameUrl(0)) {
                    currentTarget.src = lunchFrameUrl(1);
                  }
                }}
              />
              <canvas ref={canvasRef} width={FRAME_WIDTH} height={FRAME_HEIGHT} aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      <section className="menu" id="todays-menu" tabIndex={-1} aria-labelledby="menu-title">
        <div className="shell">
          <h2 id="menu-title">Today’s Menu</h2>
          <div className="menu-grid">
            {meals.map((meal) => (
              <article className="menu-card" key={meal.name}>
                <img src={meal.image} alt="" width={FRAME_WIDTH} height={FRAME_HEIGHT} loading="lazy" />
                <div className="menu-card-copy">
                  <span className="demo-label">Demo listing</span>
                  <h3>{meal.name}</h3>
                  <p>{meal.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
