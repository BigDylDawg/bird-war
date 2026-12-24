// Plays a finished fight back, one event at a time. It works nothing out about the
// fight: health starts at `start`, and only changes by what the events say.
// There's no drawing in here. It calls show(view) each time there's something new to draw.

// How long each event stays up, in milliseconds. Many events share a tick, so they
// get a turn each. All at once, nobody could follow them.
export const NORMAL = 600;
export const DOUBLE = NORMAL / 2;

const WINNERS = { left: 'You win!', right: 'The computer wins!', draw: "It's a draw!" };

// names turns a bird's id in its file into its name, like { frank: 'Frank' }.
export function createPlayer(result, names, show) {
  const birds = new Map(
    result.start.map(({ id, bird, health }) => [id, { id, bird, health, full: health, out: false }]),
  );
  let next = 0;
  let latest = null;
  let playing = false;
  let finished = false;
  let speed = NORMAL;
  let timer;

  // Both sides can have a Frank, so always say whose.
  const who = (id) => `${id.startsWith('left-') ? 'your' : "the computer's"} ${names[birds.get(id).bird]}`;

  const SENTENCES = {
    hit: ({ from, to, damage }) => `${who(from)} hits ${who(to)} for ${damage}.`,
    dodge: ({ from, to }) => `${who(to)} dodges a hit from ${who(from)}.`,
    heal: ({ bird, amount }) => `${who(bird)} heals ${amount}.`,
    out: ({ bird }) => `${who(bird)} is out!`,
  };

  function line() {
    if (latest === null) return finished ? 'The fight is over.' : 'Press Play to watch the fight.';
    const sentence = SENTENCES[latest.type](latest);
    return sentence[0].toUpperCase() + sentence.slice(1);
  }

  function view() {
    return {
      birds: [...birds.values()].map((bird) => ({ ...bird })),
      latest,
      line: line(),
      playing,
      finished,
      double: speed === DOUBLE,
      winner: finished ? WINNERS[result.winner] : '',
    };
  }

  function apply(event) {
    if (event.type === 'hit') {
      const bird = birds.get(event.to);
      bird.health = Math.max(0, bird.health - event.damage); // the last hit can be more than was left
    } else if (event.type === 'heal') {
      birds.get(event.bird).health += event.amount;
    } else if (event.type === 'out') {
      birds.get(event.bird).out = true;
    }
    latest = event;
  }

  function step() {
    if (next < result.events.length) {
      apply(result.events[next]);
      next += 1;
      wait();
    } else {
      playing = false;
      finished = true;
    }
    show(view());
  }

  function wait() {
    clearTimeout(timer);
    timer = setTimeout(step, speed);
  }

  show(view());

  return {
    play() {
      if (playing || finished) return;
      playing = true;
      step();
    },
    pause() {
      if (!playing) return;
      playing = false;
      clearTimeout(timer);
      show(view());
    },
    setDouble(double) {
      speed = double ? DOUBLE : NORMAL;
      if (playing) wait();
      show(view());
    },
    skip() {
      if (finished) return;
      clearTimeout(timer);
      result.events.slice(next).forEach(apply);
      next = result.events.length;
      latest = null; // so no single event is picked out at the end
      playing = false;
      finished = true;
      show(view());
    },
  };
}
