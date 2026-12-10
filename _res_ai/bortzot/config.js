// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Mete Fatih Cırıt and the OpenLF2 contributors
//
// Bortzot R switch. Bortzot R 开关.
//
// enabled: true lets Bortzot R play the computer fighters. false keeps Sauce's AIs (the default).
// enabled: true 让 Bortzot R 控制电脑角色. false 保留酱油的 AI (默认).
//
// fighters: "all", or a list of fighter ids, for example [1, 4, 11] for Deep, Rudolf and Davis.
// fighters: "all" 表示所有角色, 或角色 id 列表, 例如 [1, 4, 11] 表示 Deep, Rudolf 和 Davis.
//
// scale_by_difficulty: true makes Bortzot R react later on Easy, Normal and Difficult. false plays at full strength.
// scale_by_difficulty: true 让 Bortzot R 在 Easy, Normal, Difficult 难度反应更慢. false 始终全力.
const BORTZOT_CONFIG = {
  enabled: false,
  fighters: "all",
  scale_by_difficulty: true,
};
