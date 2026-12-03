const CHESS_REWARD_MODES = {
  free: {
    id: "free",
    name: "Free",
    entryCoins: 0,
    winnerCoins: 5,
  },

  bronze: {
    id: "bronze",
    name: "Bronze",
    entryCoins: 5,
    winnerCoins: 7,
    loserCoins: 2,
    platformCoins: 1,
  },

  silver: {
    id: "silver",
    name: "Silver",
    entryCoins: 10,
    winnerCoins: 14,
    loserCoins: 5,
    platformCoins: 1,
  },

  gold: {
    id: "gold",
    name: "Gold",
    entryCoins: 20,
    winnerCoins: 25,
    loserCoins: 10,
    platformCoins: 5,
  },

  platinum: {
    id: "platinum",
    name: "Platinum",
    entryCoins: 30,
    winnerCoins: 40,
    loserCoins: 15,
    platformCoins: 5,
  },

  diamond: {
    id: "diamond",
    name: "Diamond",
    entryCoins: 50,
    winnerCoins: 75,
    loserCoins: 20,
    platformCoins: 5,
  },
};

module.exports = CHESS_REWARD_MODES;