// A short "how to play" walkthrough on the blueprint. Each step points at one thing on screen.

const BOLT = '<i class="ic-bolt"></i>';
const COIN = '<i class="ic-coin"></i>';

function steps(rules, consumerCount) {
  const { wires, maxSpan, budget } = rules;
  return [
    {
      node: 'substation',
      title: 'This is your power source',
      text: 'The Old Mill Substation. Every wire has to start here, or from a pole that’s already connected to it.',
    },
    {
      selector: '.bp-loads',
      title: 'Everyone needs power',
      text: `Each building and lamp needs a little power, shown as ${BOLT}. Connect all ${consumerCount} to win. They tick off on this list as you connect them.`,
    },
    {
      selector: '#bp-tools .tool[data-tool="light"]',
      title: 'Lay wires by dragging',
      text: `Drag from the substation to a building. A wire can only stretch ${maxSpan} m, so let go on open ground: a pole goes up there and you can keep going from it.`,
    },
    {
      selector: '#bp-tools .tool[data-tool="heavy"]',
      title: 'Watch the load',
      text: `A wire carries the power for everything after it. Light wire handles ${wires.light.capacity} ${BOLT} and heavy cable ${wires.heavy.capacity} ${BOLT}. Ask for more and it burns out. The number on each wire shows what it’s carrying.`,
    },
    {
      selector: '#bp-cost',
      title: 'Stay on budget',
      text: `Wire is paid by the metre and each pole costs ${COIN} too. Spend less than ${budget.toLocaleString('en-GB')} ${COIN} to win. Spend even less for more stars.`,
    },
    {
      selector: '#bp-switch',
      title: 'Then throw the switch',
      text: 'When everything is connected, throw the switch and watch the village come back to life.',
    },
  ];
}

export class Tutorial {
  constructor(blueprint, root) {
    this.blueprint = blueprint;
    this.root = root;
    this.card = root.querySelector('#bp-coach');
    this.steps = steps(blueprint.rules, blueprint.consumers.length);
    this.index = -1;
    this.card.querySelector('[data-coach="next"]').addEventListener('click', () => this.next());
    this.card.querySelector('[data-coach="skip"]').addEventListener('click', () => this.end());
    root.querySelector('#bp-help').addEventListener('click', () => this.start());
    window.addEventListener('resize', () => this.index >= 0 && this.show());
  }

  start() {
    this.index = 0;
    this.root.classList.add('coaching');
    this.card.classList.remove('hidden');
    this.show();
  }

  next() {
    if (this.index >= this.steps.length - 1) { this.end(); return; }
    this.index++;
    this.show();
  }

  end() {
    this.index = -1;
    this.root.classList.remove('coaching');
    this.card.classList.add('hidden');
    this.root.querySelectorAll('.coach-target').forEach(el => el.classList.remove('coach-target'));
    this.blueprint.setCoachTarget(null);
  }

  show() {
    const step = this.steps[this.index];
    this.root.querySelectorAll('.coach-target').forEach(el => el.classList.remove('coach-target'));
    this.blueprint.setCoachTarget(step.node ?? null);

    this.card.querySelector('.coach-step').textContent = `How to play · ${this.index + 1} of ${this.steps.length}`;
    this.card.querySelector('h3').textContent = step.title;
    this.card.querySelector('p').innerHTML = step.text;
    this.card.querySelector('[data-coach="next"]').textContent = this.index === this.steps.length - 1 ? 'Let’s go' : 'Next →';

    // Work out what we're pointing at.
    let target;
    if (step.selector) {
      const el = this.root.querySelector(step.selector);
      el.classList.add('coach-target');
      target = el.getBoundingClientRect();
    } else {
      const node = this.blueprint.map.nodes.get(step.node);
      const view = this.blueprint.view;
      const a = view.toScreen(node.rect.minX, node.rect.minZ), b = view.toScreen(node.rect.maxX, node.rect.maxZ);
      target = { left: a.x, top: a.y, right: b.x, bottom: b.y, width: b.x - a.x, height: b.y - a.y };
    }

    // Put the card beside the target, on whichever side has room.
    const card = this.card.getBoundingClientRect();
    const gap = 18, W = window.innerWidth, H = window.innerHeight;
    const midY = Math.min(H - card.height - 12, Math.max(12, target.top + target.height / 2 - card.height / 2));
    const midX = Math.min(W - card.width - 12, Math.max(12, target.left + target.width / 2 - card.width / 2));
    const options = [
      { x: target.right + gap, y: midY, fits: target.right + gap + card.width < W },
      { x: target.left - gap - card.width, y: midY, fits: target.left - gap - card.width > 0 },
      { x: midX, y: target.bottom + gap, fits: target.bottom + gap + card.height < H },
      { x: midX, y: target.top - gap - card.height, fits: target.top - gap - card.height > 0 },
    ];
    const spot = options.find(o => o.fits) ?? options[0];
    this.card.style.left = `${spot.x}px`;
    this.card.style.top = `${spot.y}px`;
  }
}
