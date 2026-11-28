const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
test('banner preview moves with variables, passes clicks through and makes no ad requests', () => {
  const plugin = {name: 'AdsterraSimpleBanner', parameters: {AdSettings: JSON.stringify({DebugMode: 'true', AdXVar: '1', AdYVar: '2', ToggleSwitch: '1'})}};
  let visible = true;
  const coordinates = {1: 100, 2: 50};
  const children = [];
  let requests = 0;
  const switches = {value: () => visible};
  const variables = {value: id => coordinates[id]};
  const body = {
    appendChild(element) {children.push(element); element.parentNode = this;},
    removeChild(element) {children.splice(children.indexOf(element), 1); element.parentNode = null;}
  };
  const scene = {updateMain() {}};
  const context = {
    URLSearchParams,
    console: {info() {}, log() {}, warn() {}, error() {}},
    PluginManager: {parameters: name => name === plugin.name ? plugin.parameters : {}},
    SceneManager: scene,
    $gameSwitches: switches,
    $gameVariables: variables,
    window: {
      location: {href: 'http://127.0.0.1:8765/', search: ''},
      localStorage: {getItem: () => null},
      $gameSwitches: switches, $gameVariables: variables
    },
    document: {
      body,
      createElement(tag) {
        assert.equal(tag, 'div', 'Preview must not create an iframe or external script');
        return {style: {}, textContent: ''};
      }
    },
    fetch() {requests++; throw new Error('Preview must not request an ad');}
  };
  vm.runInNewContext(read('plugins/AdsterraSimpleBanner.js'), context);
  scene.updateMain();
  assert.equal(children.length, 1);
  const frame = children[0];
  assert.equal(frame.style.pointerEvents, 'none');
  assert.equal(frame.style.left, '100px');
  assert.equal(frame.style.top, '50px');
  coordinates[1] = 420;
  coordinates[2] = 160;
  scene.updateMain();
  assert.equal(children.length, 1);
  assert.equal(frame.style.left, '420px');
  assert.equal(frame.style.top, '160px');
  assert.ok(frame.textContent.includes('X:420 Y:160'));
  visible = false;
  scene.updateMain();
  assert.equal(children.length, 0);
  visible = true;
  scene.updateMain(); // No clock advance or timeout: the next update recreates the frame.
  assert.equal(children.length, 1);
  assert.notEqual(children[0], frame);
  assert.equal(children[0].style.left, '420px');
  visible = false;
  scene.updateMain();
  assert.equal(children.length, 0);
  assert.equal(requests, 0);
});

test('real banner waits ten seconds from removal without blocking updates or requesting ads during cooldown', async () => {
  const plugin = {name: 'AdsterraSimpleBanner', parameters: {AdSettings: JSON.stringify({DebugMode: 'true', AdXVar: '1', AdYVar: '2', ToggleSwitch: '1'})}};
  const settings = {...JSON.parse(plugin.parameters.AdSettings), DebugMode: 'false'};
  const params = {...plugin.parameters, AdSettings: JSON.stringify(settings)};
  let enabled = false;
  let now = 0;
  let gameUpdates = 0;
  const frames = [];
  const requests = [];
  const coordinates = {1: 24, 2: 24};
  const switches = {value: () => enabled};
  const variables = {value: id => coordinates[id]};
  const createElement = tag => {
    assert.ok(['div', 'iframe'].includes(tag));
    const element = {
      style: {}, children: [], listeners: {}, parentNode: null,
      appendChild(child) {this.children.push(child); child.parentNode = this;},
      removeChild(child) {this.children.splice(this.children.indexOf(child), 1); child.parentNode = null;},
      addEventListener(type, handler) {this.listeners[type] = handler;}
    };
    if (tag === 'iframe') frames.push(element);
    return element;
  };
  const body = createElement('div');
  const scene = {updateMain() {gameUpdates++;}};
  vm.runInNewContext(read('plugins/AdsterraSimpleBanner.js'), {
    URL, URLSearchParams,
    performance: {now: () => now},
    console: {info() {}, log() {}, warn() {}, error() {}},
    PluginManager: {parameters: name => name === plugin.name ? params : {}},
    SceneManager: scene,
    $gameSwitches: switches, $gameVariables: variables,
    window: {
      location: {href: 'http://127.0.0.1:8765/', search: '', protocol: 'http:', pathname: '/', origin: 'http://127.0.0.1:8765'},
      localStorage: {getItem: () => null}, $gameSwitches: switches, $gameVariables: variables
    },
    document: {body, createElement},
    async fetch(url, options) {requests.push({url, options}); return {ok: true};}
  });
  scene.updateMain();
  assert.equal(frames.length, 0);
  enabled = true;
  scene.updateMain();
  assert.equal(frames.length, 1, 'First display has no cooldown');
  assert.equal(frames[0].loading, 'eager', 'Banner frame must load as soon as it is attached');
  assert.equal(body.children.length, 1);
  frames[0].listeners.load(); // Simulated iframe load: no real advertising network is contacted.
  await Promise.resolve();
  assert.equal(requests.length, 1);
  for (let i = 0; i < 20; i++) scene.updateMain();
  assert.equal(frames.length, 1, 'Repeated ON updates must not reload');
  now = 500;
  enabled = false;
  scene.updateMain();
  assert.equal(body.children.length, 0, 'OFF hides immediately');
  now = 1000;
  scene.updateMain(); // Continued OFF must not restart the deadline.
  enabled = true;
  for (let i = 0; i < 20; i++) scene.updateMain();
  assert.ok(gameUpdates >= 44, 'The normal game loop keeps running during the wait');
  now = 10499;
  scene.updateMain();
  assert.equal(frames.length, 1, 'Deadline is measured from removal, not first display');
  assert.equal(body.children.length, 0);
  assert.equal(requests.length, 1, 'Waiting must not produce additional ad logs');
  coordinates[1] = 100;
  coordinates[2] = 50;
  now = 10500;
  scene.updateMain();
  assert.equal(frames.length, 2, 'An early ON request is displayed automatically at ten seconds');
  assert.equal(body.children[0].style.left, '100px');
  assert.equal(body.children[0].style.top, '50px');
  frames[1].listeners.load();
  await Promise.resolve();
  assert.equal(requests.length, 2);
  now = 11000;
  enabled = false;
  scene.updateMain();
  now = 12000;
  enabled = true;
  scene.updateMain();
  now = 13000;
  enabled = false;
  scene.updateMain();
  now = 21000;
  scene.updateMain();
  assert.equal(frames.length, 2, 'OFF cancels a pending redisplay');
  assert.equal(body.children.length, 0);
  now = 22000;
  enabled = true;
  scene.updateMain();
  assert.equal(frames.length, 3, 'ON after a long OFF does not add another ten-second wait');
  now = 60000;
  scene.updateMain();
  assert.equal(frames.length, 3, 'No automatic refresh while staying ON');
});

for (const [name, switchId] of [['AdsterraSocialBar', 3], ['AdsterraPopunder', 2]]) {
  test(`${name}: ON loads once; OFF neither unloads nor closes provider content`, async () => {
    const plugin = {name, parameters: {ShowSwitchId: String(switchId)}};
    let enabled = false;
    let insertions = 0;
    const elements = [];
    const requests = [];
    const switches = {value: id => {assert.equal(id, switchId); return enabled;}};
    const scene = {updateMain() {}};
    const context = {
      URL, URLSearchParams,
      console: {warn() {}},
      PluginManager: {parameters: key => key === plugin.name ? plugin.parameters : {}},
      SceneManager: scene,
      $gameSwitches: switches,
      window: {$gameSwitches: switches, location: {protocol: 'http:', pathname: '/', origin: 'http://127.0.0.1:8765/'}},
      document: {
        getElementById: id => elements.find(e => e.id === id),
        createElement(tag) {
          assert.equal(tag, 'script');
          return {
            listeners: {},
            addEventListener(type, callback) {this.listeners[type] = callback;},
            remove() {elements.splice(elements.indexOf(this), 1);}
          };
        },
        body: {appendChild(element) {insertions++; elements.push(element);}}
      },
      async fetch(url, options) {requests.push({url, options}); return {ok: true};}
    };
    vm.runInNewContext(read(`plugins/${name}.js`), context);
    scene.updateMain();
    assert.equal(insertions, 0);
    enabled = true;
    scene.updateMain();
    const script = elements[0];
    assert.equal(insertions, 1);
    assert.equal(requests.length, 0, 'No log until script load succeeds');
    script.listeners.load(); // Simulated load only: no external advertising code is executed.
    await Promise.resolve();
    assert.equal(requests.length, 1);
    const providerContent = {id: 'simulated-provider-content'};
    elements.push(providerContent);
    for (const value of [true, false, false, true, true, false]) {
      enabled = value;
      scene.updateMain();
      assert.deepEqual(elements, [script, providerContent]);
      assert.equal(insertions, 1);
      assert.equal(requests.length, 1);
    }
  });
}
