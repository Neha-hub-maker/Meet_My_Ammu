import { useEffect, useRef } from 'react';
import { officeDemoHref } from './officeDemo';
import { PROFILE_PATHS } from './profiles';
import { FINAL_LUNCH_FRAME, FRAME_HEIGHT, FRAME_WIDTH, lunchFrameUrl, playLunchOnScroll } from './lunchPlayback';

const meals = [
  {
    name: 'Chicken curry lunch',
    description: 'Rice, chicken curry, masoor dal, and seasonal vegetables. This is the set menu in the office lunch demo.',
    image: '/media/landing/chicken-lunch.webp',
    width: 768,
    height: 576,
    inDemo: true,
  },
  {
    name: 'Khichuri, egg & begun bhaja',
    description: 'Golden moong dal khichuri with boiled egg, fried aubergine, and a little pickle.',
    image: '/media/landing/khichuri-lunch.webp',
    width: 768,
    height: 576,
    inDemo: false,
  },
  {
    name: 'Paneer & paratha',
    description: 'Creamy paneer curry with soft, flaky paratha for scooping.',
    image: lunchFrameUrl(FINAL_LUNCH_FRAME),
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    inDemo: false,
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
                Explore lunch options <span className="down-arrow" aria-hidden="true" />
              </a>
              <a className="hero-demo-link" href="/coordinator">Coordinator demo</a>
              <a className="hero-demo-link" href="/cook/assignments">Cook demo</a>
              <a className="hero-demo-link" href="/fulfillment">Delivery demo</a>
              <a className="hero-demo-link" href="/office/track">Track office lunch</a>
            </nav>
          </header>

          <div className="hero-copy hero-copy--opening">
            <h1>Lunch feels <em>like home.</em></h1>
            <p>Home-cooked office lunches from neighborhood kitchens.</p>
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
            <h2 id="menu-title">Lunch from home</h2>
            <div className="menu-actions">
              <a className="menu-link menu-link--primary" href="/office/request">Request office lunch</a>
              <a className="menu-link" href={officeDemoHref('/office/request')}>Try the office lunch demo</a>
              <a className="menu-link" href={PROFILE_PATHS.cook}>Join as a cook</a>
              <a className="menu-link" href={PROFILE_PATHS.office}>Register your office</a>
            </div>
          </div>
          <div className="menu-grid">
            {meals.map((meal) => (
              <article className="menu-card" key={meal.name}>
                <img src={meal.image} alt="" width={meal.width} height={meal.height} loading="lazy" decoding="async" />
                <div className="menu-card-copy">
                  <span className="demo-label">{meal.inDemo ? 'Office demo menu' : 'Sample menu idea'}</span>
                  <h3>{meal.name}</h3>
                  <p>{meal.description}</p>
                </div>
              </article>
            ))}
          </div>
          <a className="landing-text-link" href="#our-story">Read why we built Meet My Ammu</a>
        </div>
      </section>

      <section className="landing-origin" id="our-story" aria-labelledby="origin-title">
        <div className="shell landing-origin-grid">
          <figure className="landing-origin-photo">
            <img
              src="/media/landing/neighborhood-kitchen.webp"
              alt="Illustration of two Bangladeshi home cooks packing lunches together"
              width={1120}
              height={630}
              loading="lazy"
              decoding="async"
            />
            <figcaption>Illustrative image</figcaption>
          </figure>
          <div>
            <h2 id="origin-title">It started with an extra portion.</h2>
            <p>We imagined a woman making lunch at home who had time to cook a little extra, and an office nearby that needed lunch for a whole team. What if several neighbors could share that order?</p>
            <p>We built Meet My Ammu so home cooks can choose when to cook, how much to take on, and see what they’ll earn. Offices can place one group request while a coordinator brings the order together.</p>
          </div>
        </div>
      </section>

      <section className="landing-process" aria-labelledby="process-title">
        <div className="shell">
          <h2 id="process-title">From kitchen to office</h2>
          <ol className="landing-process-list">
            <li><h3>Request lunch</h3><p>Tell us how many meals you need and when lunch should arrive.</p></li>
            <li><h3>Confirm the cooks</h3><p>The coordinator reviews nearby cooks and offers them a share they can accept or decline.</p></li>
            <li><h3>Follow the delivery</h3><p>Track pickup and delivery while cooks can view their recorded demo earnings.</p></li>
          </ol>
          <a className="menu-link menu-link--primary" href="/office/request">Request a trial lunch</a>
        </div>
      </section>
    </main>
  );
}
