// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Mete Fatih Cırıt and the OpenLF2 contributors
//
// Bortzot R: a neural network AI for LF2 Remastered. It comes from the learning AI of OpenLF2
// (https://github.com/OpenLF2/OpenLF2), an open source reimplementation of LF2 v2.0a. A large network ("Bort") learned
// the game in millions of fights against itself and other AIs, and Bortzot R is a small student network distilled
// from it. The network uses whole numbers only, so it gives the same keys on every computer.
//
// This file is the runtime. It reads the fight from the game objects, turns it into the network's inputs exactly as
// OpenLF2 does, runs the network and presses the keys that the network chooses. network.js holds the weights.
// hook.js, which each _res_ai/ID.js includes, loads both files once and calls window.Bortzot.tick for each computer
// fighter on every tick.
(function () {
  "use strict";
  if (window.Bortzot) return;

  // ---- The integer network (OpenLF2's LF2NET01 format: int8 weights, int32 biases, a power-of-two shift a layer) ----
  function decodeBase64(text) {
    const binary = atob(text.replace(/[^A-Za-z0-9+/=]/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  function parseNetwork(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const magic = String.fromCharCode(...bytes.subarray(0, 8));
    if (magic !== "LF2NET01") throw new Error("Bortzot: not an LF2NET01 network");
    let at = 8;
    const u32 = () => { const v = view.getUint32(at, true); at += 4; return v; };
    const inputs = u32(), tableCount = u32(), layerCount = u32(), scale = u32();
    const tables = [];
    for (let t = 0; t < tableCount; t++) tables.push(u32());
    const layers = [];
    let previous = inputs;
    for (let n = 0; n < layerCount; n++) {
      const width = u32();
      const weights = new Int8Array(bytes.buffer, bytes.byteOffset + at, width * previous);
      at += width * previous;
      const rows = [];
      if (n === 0) {
        for (const size of tables) {
          rows.push(new Int8Array(bytes.buffer, bytes.byteOffset + at, size * width));
          at += size * width;
        }
      }
      const biases = new Int32Array(width);
      for (let i = 0; i < width; i++) { biases[i] = view.getInt32(at, true); at += 4; }
      const shift = u32();
      layers.push({width, inputs: previous, weights, rows, biases, shift});
      previous = width;
    }
    if (at !== bytes.length) throw new Error("Bortzot: data after the last layer");
    return {inputs, tables, layers, scale};
  }

  // round(a, s) = (a + 2^(s-1)) >> s with an arithmetic shift. The sums stay below 2^53, so doubles are exact.
  function roundShift(value, shift) {
    if (shift === 0) return value;
    return Math.floor((value + 2 ** (shift - 1)) / 2 ** shift);
  }

  function runNetwork(net, numbers, ids) {
    let current = new Float64Array(net.inputs);
    for (let i = 0; i < net.inputs && i < numbers.length; i++) current[i] = numbers[i];
    for (let n = 0; n < net.layers.length; n++) {
      const layer = net.layers[n];
      const next = new Float64Array(layer.width);
      // Only the inputs that are not 0 add to the sums.
      const active = [];
      for (let c = 0; c < layer.inputs; c++) if (current[c] !== 0) active.push(c);
      for (let row = 0; row < layer.width; row++) {
        let sum = layer.biases[row];
        const base = row * layer.inputs;
        for (const c of active) sum += layer.weights[base + c] * current[c];
        for (let t = 0; t < layer.rows.length; t++) {
          let id = t < ids.length ? ids[t] : 0;
          if (id < 0 || id >= net.tables[t]) id = 0;
          sum += net.scale * layer.rows[t][id * layer.width + row];
        }
        let value = roundShift(sum, layer.shift);
        if (value > 32767) value = 32767;
        if (value < -32768) value = -32768;
        if (n + 1 < net.layers.length && value < 0) value = 0;
        next[row] = value;
      }
      current = next;
    }
    return current;
  }

  // ---- The inputs (the same numbers as OpenLF2's student network, inputs version 3) ----
  const FIGHTER_FIELDS = [
    ["x", 200, "x"], ["y", 100, "raw"], ["z", 100, "z"], ["vx", 1000, "v"], ["vy", 1000, "raw"], ["vz", 1000, "raw"],
    ["facing_left", 1, "f"], ["wait_counter", 10, "raw"], ["frame_wait", 10, "raw"], ["hp", 500, "raw"],
    ["dark_hp", 500, "raw"], ["mp", 500, "raw"], ["blink", 50, "raw"], ["fall_points", 60, "raw"],
    ["timer_b8", 45, "raw"], ["hit_lag", 10, "raw"], ["attack_rest", 10, "raw"], ["held_item", 1, "flag"],
    ["catching", 1, "flag"], ["caught_by", 1, "flag"], ["catch_timer", 100, "raw"], ["free_in", 10, "raw"],
    ["move_tick", 20, "raw"], ["armor", 10, "raw"], ["super_window", 10, "raw"], ["dash_counter", 10, "raw"],
  ];
  const SMALL_FIELDS = [
    ["x", 200, "x"], ["y", 100, "raw"], ["z", 100, "z"], ["vx", 1000, "v"], ["vy", 1000, "raw"], ["facing_left", 1, "f"],
    ["hp", 500, "raw"], ["mp", 500, "raw"], ["blink", 50, "raw"], ["fall_points", 60, "raw"], ["held_item", 1, "flag"],
    ["catching", 1, "flag"], ["caught_by", 1, "flag"],
  ];
  const OBJECT_FIELDS = [
    ["present", 1, "raw"], ["x", 200, "x"], ["y", 100, "raw"], ["z", 100, "z"], ["vx", 1000, "v"], ["vy", 1000, "raw"],
    ["hp", 100, "raw"], ["holder", 1, "flag"], ["hit_injury", 100, "raw"],
  ];
  // Inputs version 3 leaves these at 0: a mod cannot compute them as OpenLF2 does.
  const DROPPED = new Set(["catching", "caught_by", "catch_timer", "free_in", "move_tick", "armor", "super_window",
    "dash_counter"]);
  const STATE_GROUPS = [[3, 15, 100, 301], [4, 5, 6], [7, 8], [10, 11, 16, 18], [12, 14], [13]];
  const HISTORY_TURNS = [1, 2, 4, 8];
  const RING_TURNS = 9;
  const KEPT = ["present", "x", "y", "z", "vx", "vy", "hp", "keys", "state", "frame"];
  const SHOWN_HISTORY = [["x", 200, "x"], ["y", 100, "raw"], ["z", 100, "z"], ["vx", 1000, "v"], ["vy", 1000, "raw"],
    ["hp", 500, "raw"]];
  const HISTORY_IDS = [[0, 1], [1, 1], [0, 0]]; // (position in HISTORY_TURNS, side)
  const STUDENT_OBJECTS = 6;
  const OBSERVED_OBJECTS = 16;
  const KEPT_OTHERS = 7;
  const FUTURES = 8;
  const NUMBERS = 542;

  function scaled(value, divisor) {
    const result = Math.floor(value * 64 / divisor);
    return result > 2047 ? 2047 : result < -2048 ? -2048 : result;
  }
  function clip(value, low, high) { return value < low ? low : value > high ? high : value; }
  function stateBucket(state) {
    if (state < 200) return clip(state, 0, 255);
    return clip(200 + (Math.floor(state / 100) % 56), 0, 255);
  }
  function recordId(record) { return record < 0 || record > 254 ? 255 : record; }
  function bit(value, position) { return Math.floor(value / 2 ** position) % 2; }

  // The memory of one fighter: the ring of kept turns (this fighter and its nearest enemy) and the held keys.
  function newMemory() {
    return {turn: -1, past: new Int32Array(RING_TURNS * 2 * KEPT.length), mask: 0, previousMask: 0, written: 0,
      decisions: 0, action: 0, lastTime: -1};
  }

  // view: {width, near, far, tokens: [me, enemy, second, ally] (null when absent), objects: [up to 16 object tokens]}.
  // A fighter token holds the fields of OpenLF2's observation of a fighter, an object token those of an
  // object. Returns {numbers, ids, sign}, and keeps this turn in the memory.
  function encode(view, memory) {
    const [me, enemy] = view.tokens;
    // This turn into the ring.
    memory.turn += 1;
    for (let side = 0; side < 2; side++) {
      const token = view.tokens[side];
      const at = ((memory.turn % RING_TURNS) * 2 + side) * KEPT.length;
      for (let k = 0; k < KEPT.length; k++) memory.past[at + k] = token ? (token[KEPT[k]] | 0) : 0;
    }
    const sign = enemy.x >= me.x ? 1 : -1;
    const x0 = me.x, z0 = me.z, team = me.team;
    const numbers = [];
    let present = true;
    const push = (value) => numbers.push(present ? value : 0);
    const behind = sign > 0 ? x0 : view.width - x0;
    push(scaled(behind, 200));
    push(scaled(view.width - behind, 200));
    push(scaled(z0 - view.near, 100));
    push(scaled(view.far - z0, 100));
    const value = (raw, divisor, kind) => {
      if (kind === "x") return scaled((raw - x0) * sign, divisor);
      if (kind === "z") return scaled(raw - z0, divisor);
      if (kind === "v") return scaled(raw * sign, divisor);
      if (kind === "f") return (raw > 0 ? -64 : 64) * sign;
      if (kind === "flag") return raw > 0 ? 64 : 0;
      return scaled(raw, divisor);
    };
    const span = (a, b, divisor) => {
      a = (a - x0) * sign;
      b = (b - x0) * sign;
      push(scaled(Math.min(a, b), divisor));
      push(scaled(Math.max(a, b), divisor));
    };
    const keysOf = (keys) => {
      const left = bit(keys, 2), right = bit(keys, 3);
      push(bit(keys, 0) * 64);
      push(bit(keys, 1) * 64);
      push((sign > 0 ? right : left) * 64);
      push((sign > 0 ? left : right) * 64);
      push(bit(keys, 4) * 64);
      push(bit(keys, 5) * 64);
      push(bit(keys, 6) * 64);
    };
    const zeros = (count) => { for (let i = 0; i < count; i++) numbers.push(0); };
    const flags = (state) => { for (const group of STATE_GROUPS) push(group.includes(state) ? 64 : 0); };
    for (let position = 0; position < 2; position++) {
      const token = view.tokens[position];
      present = !!token;
      const t = token || {};
      push(64);
      for (const [name, divisor, kind] of FIGHTER_FIELDS) {
        if (DROPPED.has(name)) numbers.push(0); else push(value(t[name] | 0, divisor, kind));
      }
      keysOf(t.keys | 0);
      push(t.attack_present ? 64 : 0);
      span(t.attack_x0 | 0, t.attack_x1 | 0, 200);
      push(scaled(t.attack_y0 | 0, 100));
      push(scaled(t.attack_y1 | 0, 100));
      push(scaled(t.attack_zwidth | 0, 100));
      push(scaled(t.attack_injury | 0, 100));
      push(scaled(t.attack_fall | 0, 60));
      push(scaled(t.attack_bdefend | 0, 60));
      zeros(2); // to_hit, move_left
      span(t.body_x0 | 0, t.body_x1 | 0, 200);
      push(scaled(t.body_y0 | 0, 100));
      push(scaled(t.body_y1 | 0, 100));
      zeros(7 + 14 + 14 + 7); // the inputs that act now, its specials, soon, and the presses that acted
    }
    for (let position = 2; position < 4; position++) {
      const token = view.tokens[position];
      present = !!token;
      const t = token || {};
      push(64);
      for (const [name, divisor, kind] of SMALL_FIELDS) {
        if (DROPPED.has(name)) numbers.push(0); else push(value(t[name] | 0, divisor, kind));
      }
      flags(t.state | 0);
      push(t.attack_present ? 64 : 0);
      span(t.attack_x0 | 0, t.attack_x1 | 0, 200);
      push(scaled(t.attack_injury | 0, 100));
    }
    const ids = [recordId(me.record), clip(me.frame, 0, 399), stateBucket(me.state),
      recordId(enemy.record), clip(enemy.frame, 0, 399), stateBucket(enemy.state)];
    // The nearest objects (ties by token order).
    const objects = view.objects.slice(0, OBSERVED_OBJECTS);
    const order = objects.map((o, i) => ({i, d: Math.abs(o.x - x0) + Math.abs(o.z - z0)}));
    order.sort((a, b) => a.d - b.d || a.i - b.i);
    for (let slot = 0; slot < STUDENT_OBJECTS; slot++) {
      const o = slot < order.length ? objects[order[slot].i] : null;
      present = !!o;
      const t = o || {};
      for (const [name, divisor, kind] of OBJECT_FIELDS) push(value(name === "present" ? 1 : (t[name] | 0), divisor, kind));
      push(o && o.team === team ? 64 : 0);
      ids.push(o ? recordId(o.record) : 0);
    }
    present = true;
    zeros(FUTURES * 11); // the future boxes of OpenLF2's danger map
    // The history: this fighter and its nearest enemy of each kept turn, relative to now and mirrored by now's sign.
    const past = memory.past, K = KEPT.length;
    for (const back of HISTORY_TURNS) {
      const slot = (((memory.turn - back) % RING_TURNS) + RING_TURNS) % RING_TURNS;
      for (let side = 0; side < 2; side++) {
        const at = (slot * 2 + side) * K;
        present = past[at] > 0;
        push(64);
        for (const [name, divisor, kind] of SHOWN_HISTORY) push(value(past[at + KEPT.indexOf(name)], divisor, kind));
        keysOf(past[at + 7]);
        flags(past[at + 8]);
      }
    }
    ids.push(view.tokens[2] ? recordId(view.tokens[2].record) : 0);
    ids.push(view.tokens[3] ? recordId(view.tokens[3].record) : 0);
    for (const [turnPosition, side] of HISTORY_IDS) {
      const slot = (((memory.turn - HISTORY_TURNS[turnPosition]) % RING_TURNS) + RING_TURNS) % RING_TURNS;
      const at = (slot * 2 + side) * K;
      ids.push(past[at] > 0 ? clip(past[at + 9], 0, 399) : 0);
    }
    if (numbers.length !== NUMBERS) throw new Error("Bortzot: " + numbers.length + " inputs");
    return {numbers, ids, sign};
  }

  // The 72 actions: 9 directions (vertical: 0 none, 1 up, 2 down; horizontal: 0 none, 1 toward, 2 away) times 8 button
  // sets. Keys: up 1, down 2, left 4, right 8, attack 16, jump 32, defend 64.
  const DIRECTIONS = [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 1], [2, 2]];
  const BUTTONS = [0, 16, 32, 64, 48, 80, 96, 112];
  function actionMask(action, sign) {
    const direction = DIRECTIONS[Math.floor(action / 8)];
    let mask = BUTTONS[action % 8];
    if (direction[0] === 1) mask += 1; else if (direction[0] === 2) mask += 2;
    const toward = sign > 0 ? 8 : 4, away = sign > 0 ? 4 : 8;
    if (direction[1] === 1) mask += toward; else if (direction[1] === 2) mask += away;
    return mask;
  }
  function argmax(values) {
    let best = 0;
    for (let i = 1; i < values.length; i++) if (values[i] > values[best]) best = i;
    return best;
  }

  // ---- Reading LF2 Remastered through the proxied objects of the loader (load_ai.js nameMap) ----
  // As in OpenLF2: the attack kinds that hurt and the frame states of objects that fly.
  const HURTING = new Set([0, 4, 5, 6, 10, 11, 15, 16]);
  const FLYING = new Set([3000, 3001, 3003, 3005, 3006, 1002, 2000]);
  const DEFAULT_ZWIDTH = 15;
  const KEY_NAMES = [["up", "holding_up"], ["down", "holding_down"], ["left", "holding_left"],
    ["right", "holding_right"], ["A", "holding_a"], ["J", "holding_j"], ["D", "holding_d"]];

  // The special moves (OpenLF2 control, as in LF2): Defend, then a direction or Jump, then Attack or Jump, each a fresh
  // press. Another press between them breaks the sequence. LF2 Remastered does not start these moves from the keys of a
  // computer fighter, so the runtime follows its own presses and sets the game's flag of the move (DrA = 3 and the
  // others), as the loader's helpers do. Keys: 0 up, 1 down, 2 left, 3 right, 4 attack, 5 jump, 6 defend.
  const SEQUENCES = [[3, 4, "DrA"], [2, 4, "DlA"], [0, 4, "DuA"], [1, 4, "DdA"], [3, 5, "DrJ"], [2, 5, "DlJ"],
    [0, 5, "DuJ"], [1, 5, "DdJ"], [5, 4, "DJA"]];
  const DEFEND = 6;
  function interrupted(pressed, expected, advanced) {
    for (let k = 0; k < 7; k++) if (pressed[k] && (!advanced || k !== expected)) return true;
    return false;
  }
  // One tick of the sequences with the presses of the tick; sets the flag of a completed sequence on `self`.
  function sequenceTick(self, memory, pressed) {
    if (!memory.sequences) memory.sequences = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let index = 0; index < SEQUENCES.length; index++) {
      const [second, third, flag] = SEQUENCES[index];
      let state = memory.sequences[index], advanced = false;
      if (state === 0 && pressed[DEFEND]) { state = 1; advanced = true; }
      if (state === 1) {
        if (pressed[second]) { state = 2; advanced = true; } else if (interrupted(pressed, DEFEND, advanced)) state = 0;
      }
      if (state === 2) {
        if (pressed[third]) { state = 3; advanced = true; } else if (interrupted(pressed, second, advanced)) state = 0;
      }
      if (state === 3) {
        self[flag] = 3;
        state = 0;
      }
      memory.sequences[index] = state;
    }
  }

  function clamp16(value) { return value > 32767 ? 32767 : value < -32768 ? -32768 : value; }
  function speed(value) { return clamp16(Math.floor((value || 0) * 100 + 0.5)); }
  function num(value) { return typeof value === "number" && isFinite(value) ? value : 0; }

  // The world box of a body or an interaction.
  function worldBox(frame, region, x, y, facingLeft) {
    const width = num(region.w), height = num(region.h);
    const x0 = facingLeft ? num(frame.centerx) + x - width - num(region.x) : num(region.x) + x - num(frame.centerx);
    const y0 = num(region.y) + y - num(frame.centery);
    return [x0, x0 + width, y0, y0 + height];
  }

  function frameOf(o) {
    const data = o.data;
    const frames = data && data.frames;
    return (frames && frames[o.frame]) || null;
  }
  // The items of a proxied array, read by index: the loader's proxy does not give arrays a working iterator.
  function list(value) {
    const out = [];
    const count = value ? num(value.length) : 0;
    for (let i = 0; i < count; i++) out.push(value[i]);
    return out;
  }

  // The keys of another fighter: held keys, or a press of this tick.
  function keysOf(o) {
    let keys = 0;
    for (let k = 0; k < KEY_NAMES.length; k++) {
      if (num(o[KEY_NAMES[k][1]]) > 0 || num(o[KEY_NAMES[k][0]]) > 0) keys += 1 << k;
    }
    return keys;
  }

  function fighterToken(o, keys) {
    const frame = frameOf(o);
    const x = num(o.x), y = num(o.y), facingLeft = num(o.facing) === 1;
    const token = {
      present: 1, record: num(o.id), team: num(o.team), x, y, z: num(o.z),
      vx: speed(o.x_velocity), vy: speed(o.y_velocity), vz: speed(o.z_velocity), facing_left: facingLeft ? 1 : 0,
      frame: num(o.frame), state: frame ? num(frame.state) : 0, wait_counter: num(o.waiting),
      frame_wait: frame ? num(frame.wait) : 0, hp: num(o.hp), dark_hp: num(o.dark_hp), max_hp: num(o.max_hp),
      mp: num(o.mp), blink: num(o.blink), fall_points: num(o.fall), timer_b8: num(o.bdefend_counter),
      hit_lag: num(o.shake), attack_rest: num(o.attack_rest), held_item: num(o.weapon_type) > 0 ? 1 : 0, keys,
      body_x0: 0, body_x1: 0, body_y0: 0, body_y1: 0, attack_present: 0, attack_x0: 0, attack_x1: 0, attack_y0: 0,
      attack_y1: 0, attack_zwidth: 0, attack_injury: 0, attack_fall: 0, attack_bdefend: 0,
    };
    if (frame) {
      const bodies = list(frame.bdys);
      if (bodies.length) [token.body_x0, token.body_x1, token.body_y0, token.body_y1] = worldBox(frame, bodies[0], x, y, facingLeft);
      // The strongest attack box of the frame (the first one on equal injury).
      let best = null;
      for (const itr of list(frame.itrs)) {
        if (HURTING.has(num(itr.kind)) && (!best || num(itr.injury) > num(best.injury))) best = itr;
      }
      if (best) {
        token.attack_present = 1;
        [token.attack_x0, token.attack_x1, token.attack_y0, token.attack_y1] = worldBox(frame, best, x, y, facingLeft);
        token.attack_zwidth = num(best.zwidth) !== 0 ? num(best.zwidth) : DEFAULT_ZWIDTH;
        token.attack_injury = num(best.injury);
        token.attack_fall = num(best.fall);
        token.attack_bdefend = num(best.bdefend);
      }
    }
    return token;
  }

  function objectToken(o) {
    const frame = frameOf(o);
    const x = num(o.x), y = num(o.y), facingLeft = num(o.facing) === 1;
    const state = frame ? num(frame.state) : 0;
    let injury = 0;
    if (frame) {
      for (const itr of list(frame.itrs)) {
        if (HURTING.has(num(itr.kind))) { injury = num(itr.injury); break; }
      }
    }
    return {present: 1, record: num(o.id), team: num(o.team), holder: state === 1001 ? 1 : 0, x, y, z: num(o.z),
      vx: speed(o.x_velocity), vy: speed(o.y_velocity), hp: clamp16(num(o.hp)), hit_injury: injury, flying: FLYING.has(state)};
  }

  // The view of fighter `selfIndex`, as OpenLF2 builds it: this fighter, its
  // nearest enemy, second nearest enemy and nearest ally among the 7 nearest characters, and up to 16 objects (the
  // other items and the characters past the 7 nearest, flying ones first). `ownKeys` are the keys that Bortzot holds.
  function readView(game, selfIndex, info, ownKeys) {
    const objects = game.objects, exists = game.exists;
    const self = objects[selfIndex];
    const sx = num(self.x), sz = num(self.z), team = num(self.team);
    const characters = [], items = [];
    const count = Math.min(num(exists.length) || 400, 400);
    for (let index = 0; index < count; index++) {
      if (index === selfIndex || !exists[index]) continue;
      const o = objects[index];
      if (!o || !o.data) continue;
      if (num(o.type) === 0) characters.push({index, o, key: (Math.abs(num(o.x) - sx) + Math.abs(num(o.z) - sz)) * 1024 + index});
      else items.push({index, o});
    }
    characters.sort((a, b) => a.key - b.key);
    const shown = characters.slice(0, KEPT_OTHERS);
    let enemy = null, second = null, ally = null;
    for (const entry of shown) {
      if (num(entry.o.hp) <= 0) continue;
      if (num(entry.o.team) !== team) {
        if (!enemy) enemy = entry; else if (!second) second = entry;
      } else if (!ally) ally = entry;
    }
    // The characters past the 7 nearest count as objects, as in OpenLF2.
    for (const entry of characters.slice(KEPT_OTHERS)) items.push(entry);
    items.sort((a, b) => a.index - b.index);
    const tokens = items.map((entry) => objectToken(entry.o));
    const flying = tokens.filter((t) => t.flying), resting = tokens.filter((t) => !t.flying);
    return {
      width: num(info.width), near: num(info.near), far: num(info.far),
      tokens: [fighterToken(self, ownKeys), enemy && fighterToken(enemy.o, keysOf(enemy.o)),
        second && fighterToken(second.o, keysOf(second.o)), ally && fighterToken(ally.o, keysOf(ally.o))],
      objects: flying.concat(resting).slice(0, OBSERVED_OBJECTS),
    };
  }

  // A decision every second tick, as in the training, and the keys change on the ticks between.
  // Below CRAZY! the held keys change only on every `every`-th decision, so the fighter reacts later.
  const EVERY = {"-1": 1, "0": 2, "1": 3, "2": 5};
  // Stage mode (mode 1): the network does not see the walls of a stage phase. A stage enemy far to the right of the
  // players walked away from them and never came in (OpenLF2 keeps such a fighter inside the players' walls, but a mod
  // cannot move it). So outside the players' area (x below 0 or above the phase bound), Bortzot R lets the AI of the
  // file play, which walks in. It takes over again 40 pixels inside, with a new memory.
  const STAGE_MODE = 1, STAGE_MARGIN = 40;
  function outsideStage(self, memory, info) {
    if (num(info.mode) !== STAGE_MODE || info.bound === undefined) return false;
    const x = num(self.x), bound = num(info.bound);
    const inside = memory.outside ? x >= STAGE_MARGIN && x <= bound - STAGE_MARGIN : x >= 0 && x <= bound;
    if (!inside && !memory.outside) Object.assign(memory, newMemory());
    memory.outside = !inside;
    return !inside;
  }

  function tick(game, self, memory, info) {
    if (outsideStage(self, memory, info)) return false;
    const time = num(info.time);
    if (time !== memory.lastTime) {
      memory.lastTime = time;
      if (time % 2 === 1) {
        const view = readView(game, num(self.num), info, memory.mask);
        const mask = window.Bortzot.decide(view, memory);
        const every = info.scale ? (EVERY[String(info.difficulty)] || 1) : 1;
        if (mask !== null && (memory.decisions - 1) % every === 0) memory.pending = mask;
        // The state of each fighter, for a look from the developer tools: Bortzot.status[index].
        window.Bortzot.status[num(self.num)] = {id: num(self.id), decisions: memory.decisions, action: memory.action,
          keys: memory.mask, enemy: view.tokens[1] ? view.tokens[1].record : -1};
      } else if (memory.pending !== undefined && memory.pending !== memory.mask) {
        memory.previousMask = memory.mask;
        memory.mask = memory.pending;
        memory.changed = time;
      }
    }
    // Like a player's keyboard. The game keeps the keys of the last tick beside the keys of this tick (the loader's
    // `holding_*` names), and a key is a press when it is down now and was up on the last tick. The game's own AI
    // call moves these copies on every tick, and it keeps left and right of two ticks back too, for its rule against
    // left, right, left on three ticks (it clears left and right for 15 ticks). A custom id() skips that call, so the
    // runtime moves the copies itself. Its keys change only every second tick, so that rule never fires.
    self.left_before = num(self.holding_left);
    self.right_before = num(self.holding_right);
    const fresh = [];
    for (let k = 0; k < KEY_NAMES.length; k++) {
      const held = (memory.mask >> k) & 1, before = (memory.written >> k) & 1;
      self[KEY_NAMES[k][1]] = before;
      self[KEY_NAMES[k][0]] = held;
      fresh.push(held === 1 && before === 0);
    }
    memory.written = memory.mask;
    if (time === memory.lastSequenceTime) return true;
    memory.lastSequenceTime = time;
    sequenceTick(self, memory, fresh);
    return true;
  }

  let network = null;
  function loadNetwork() {
    if (!network && window.BORTZOT_NETWORK) network = parseNetwork(decodeBase64(window.BORTZOT_NETWORK));
    return network;
  }

  window.Bortzot = {
    version: "Bortzot R 0.1",
    status: {},
    newMemory, encode, actionMask, argmax, parseNetwork, decodeBase64, runNetwork, loadNetwork, readView, tick,
    // One decision for a view (see `encode`): the mask of keys to hold, or null without an enemy.
    decide(view, memory) {
      if (!view.tokens[0] || !view.tokens[1]) return null;
      const net = loadNetwork();
      if (!net) return null;
      const {numbers, ids, sign} = encode(view, memory);
      const logits = runNetwork(net, numbers, ids);
      const action = argmax(logits);
      memory.action = action;
      memory.decisions += 1;
      return actionMask(action, sign);
    },
  };
})();
