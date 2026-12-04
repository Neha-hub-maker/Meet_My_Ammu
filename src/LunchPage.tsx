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
  const posterRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const story = storyRef.current;
    const stage = stageRef.current;
    const poster = posterRef.current;
    const canvas = canvasRef.current;
    if (story && stage && poster && canvas) return playLunchOnScroll(story, stage, poster, canvas);
  }, []);

  return (
    <main>
      <section className="lunch-story" ref={storyRef}>
        <div className="hero-stage" ref={stageRef}>
          <div className="scene-light" aria-hidden="true" />
          <div className="hero-photo">
            <img
              ref={posterRef}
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
            <canvas ref={canvasRef} aria-hidden="true" />
          </div>
          <div className="scene-shade" aria-hidden="true" />

          <header className="hero-header">
            <span className="wordmark">Meet_My_Ammu</span>
            <nav className="hero-nav" aria-label="Main navigation">
              <a className="menu-link" href="#todays-menu">
                See today’s menu <span className="down-arrow" aria-hidden="true" />
              </a>
              <a className="hero-demo-link" href="/coordinator">Coordinator demo</a>
              <a className="hero-demo-link" href="/cook/assignments">Cook demo</a>
              <a className="hero-demo-link" href="/fulfillment">Delivery demo</a>
              <a className="hero-demo-link" href="/office/track">Track office lunch</a>
            </nav>
          </header>

          <div className="hero-copy hero-copy--opening">
            <h1>Lunch feels <em>like home.</em></h1>
            <p>Home-cooked lunches from Ammu’s kitchen.</p>
          </div>
          <div className="hero-copy hero-copy--pullback">
            <h2>Made to <em>linger.</em></h2>
            <p>Creamy paneer, flaky paratha.</p>
          </div>
          <div className="scroll-cue" aria-hidden="true">
            <span className="down-arrow" />
            <span>Scroll to explore</span>
            <span className="scroll-track" />
          </div>
        </div>
      </section>

      <section className="menu" id="todays-menu" tabIndex={-1} aria-labelledby="menu-title">
        <div className="shell">
          <div className="menu-heading">
            <h2 id="menu-title">Today’s Menu</h2>
            <a className="menu-link menu-link--primary" href="/office/request">Request office lunch</a>
          </div>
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
