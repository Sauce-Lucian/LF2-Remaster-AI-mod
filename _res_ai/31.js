// Sauce's Hunter AI.
include("functions.js");
include("moves.js");
include("bortzot/hook.js");

function ego() {
  // Defining variables.
  const [enemies, balls, drinks, weapons, FlyingWeapons, etc] = detection();
  
  let WarningAndSpecialMove = [false, false];

  // Arguments for ego_basic_move:
  // punch melee, second type of dash attack melee,
  // MinX, MaxX, MinZ, MaxZ, DashX, DashZ,
  // second type of dash attack need,
  // All the detected objects.
  ego_basic_move(
    false, false,
    3, 11, 3, 11, 120, 20,
    true,
    enemies, balls, FlyingWeapons, WarningAndSpecialMove
  );

  return 0;
}

// Bortzot R plays this fighter when bortzot/config.js turns it on. Otherwise -1 lets the game's AI
// play, with Sauce's ego() for the special moves.
function id() {
  if (bortzot()) return;
  return -1;
}
