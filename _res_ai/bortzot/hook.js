// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Mete Fatih Cırıt and the OpenLF2 contributors
//
// Bortzot R hook: each _res_ai/ID.js includes this file and calls bortzot() at the start of id(). When the switch in
// bortzot/config.js is on, Bortzot R plays the fighter and bortzot() returns true. Otherwise, while the network
// still loads, or while a stage fighter is outside the players' area, it returns false and Sauce's AI plays.
include("bortzot/config.js");

let bortzot_memory = null;

function bortzot() {
  if (!BORTZOT_CONFIG.enabled) return false;
  const fighters = BORTZOT_CONFIG.fighters;
  if (fighters !== "all" && !fighters.includes(self.id)) return false;
  if (!window.Bortzot || !window.BORTZOT_NETWORK) {
    bortzot_load();
    return false;
  }
  // A new fight starts with a new memory.
  if (!bortzot_memory || elapsed_time < bortzot_memory.lastTime) bortzot_memory = window.Bortzot.newMemory();
  try {
    return window.Bortzot.tick(game, self, bortzot_memory, {
      width: bg_width, near: bg_zwidth1, far: bg_zwidth2, time: elapsed_time, difficulty: difficulty,
      scale: BORTZOT_CONFIG.scale_by_difficulty, mode: mode, bound: game.stage_bound,
    });
  } catch (error) {
    // Sauce's AI plays this fighter when Bortzot R fails, for example after a game update.
    if (!window.BortzotFailed) console.error("Bortzot R failed, Sauce's AI plays:", error);
    window.BortzotFailed = true;
    return false;
  }
}

// Loads the runtime and the network once, for all fighters.
function bortzot_load() {
  if (window.BortzotLoading) return;
  window.BortzotLoading = true;
  for (const name of ["network.js", "bortzot.js"]) {
    const script = document.createElement("script");
    script.src = "./_res_ai/bortzot/" + name;
    document.head.appendChild(script);
  }
}
