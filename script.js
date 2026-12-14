(() => {
  "use strict";

  const GAME_DURATION = 60;
  const BASKET_WIDTH = 82;
  const BASKET_HEIGHT = 62;
  const BASKET_BOTTOM = 13;

  // Score thresholds unlock five increasingly challenging stages and five bouquets.
  const LEVELS = [
    { name: "Seedling", threshold: 0, spawnEvery: 0.51, minSpeed: 105, maxSpeed: 140, bouquet: "assets/bouquet-blush.svg", bouquetName: "Gentle Blush" },
    { name: "First Bloom", threshold: 25, spawnEvery: 0.41, minSpeed: 125, maxSpeed: 160, bouquet: "assets/bouquet-lavender.svg", bouquetName: "Lavender Wishes" },
    { name: "Blossom", threshold: 39, spawnEvery: 0.31, minSpeed: 150, maxSpeed: 180, bouquet: "assets/bouquet-sunshine.svg", bouquetName: "Golden Sunshine" },
    { name: "Wild Garden", threshold: 79, spawnEvery: 0.25, minSpeed: 178, maxSpeed: 200, bouquet: "assets/bouquet-wildflower.svg", bouquetName: "Wildflower Dream" },
    { name: "Master Florist", threshold: 100, spawnEvery: 0.20, minSpeed: 205, maxSpeed: 2900, bouquet: "assets/bouquet-royal.svg", bouquetName: "Royal Garden" }
  ];

  const COMMON_FLOWERS = ["🌷", "🌸", "🌼", "🌻", "🌹", "💮"];
  const BONUS_FLOWERS = ["🌺", "💐", "🌟"];

  const introScreen = document.getElementById("introScreen");
  const gameScreen = document.getElementById("gameScreen");
  const startButton = document.getElementById("startGameBtn");
  const playAgainButton = document.getElementById("playAgainBtn");
  const gameArea = document.getElementById("gameArea");
  const basket = document.getElementById("basket");
  const catchLayer = document.getElementById("catchLayer");
  const scoreValue = document.getElementById("scoreValue");
  const timeValue = document.getElementById("timeValue");
  const timerBar = document.getElementById("timerBar");
  const levelValue = document.getElementById("levelValue");
  const levelName = document.getElementById("levelName");
  const levelFill = document.getElementById("levelFill");
  const resultOverlay = document.getElementById("resultOverlay");
  const resultScore = document.getElementById("resultScore");
  const resultMessage = document.getElementById("resultMessage");
  const resultBouquet = document.getElementById("resultBouquet");
  const resultBouquetName = document.getElementById("resultBouquetName");
  const levelToast = document.getElementById("levelToast");

  const requiredElements = [
    introScreen, gameScreen, startButton, playAgainButton, gameArea, basket,
    catchLayer, scoreValue, timeValue, timerBar, levelValue, levelName,
    levelFill, resultOverlay, resultScore, resultMessage, resultBouquet,
    resultBouquetName, levelToast
  ];

  if (requiredElements.some(element => !element)) {
    console.error("Flower Catcher could not start: one or more required HTML elements are missing.");
    return;
  }

  let score = 0;
  let elapsed = 0;
  let spawnElapsed = 0;
  let lastFrameTime = 0;
  let running = false;
  let animationFrameId = null;
  let flowers = [];
  let basketCenter = 0;
  let areaWidth = 0;
  let areaHeight = 0;
  let keyboardDirection = 0;
  let currentLevelIndex = 0;
  let toastTimeoutId = null;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function measureGameArea() {
    areaWidth = gameArea.clientWidth;
    areaHeight = gameArea.clientHeight;
    basketCenter = clamp(basketCenter || areaWidth / 2, BASKET_WIDTH / 2, areaWidth - BASKET_WIDTH / 2);
    positionBasket();
  }

  function positionBasket() {
    basket.style.left = `${basketCenter}px`;
  }

  function setBasketFromPointer(event) {
    if (!running) return;
    const bounds = gameArea.getBoundingClientRect();
    basketCenter = clamp(event.clientX - bounds.left, BASKET_WIDTH / 2, bounds.width - BASKET_WIDTH / 2);
    positionBasket();
  }

  function getCurrentLevel() {
    return LEVELS[currentLevelIndex];
  }

  function showLevelToast(level) {
    levelToast.textContent = `LEVEL ${currentLevelIndex + 1} · ${level.name}`;
    levelToast.classList.remove("is-hidden", "show-level-toast");
    void levelToast.offsetWidth;
    levelToast.classList.add("show-level-toast");
    window.clearTimeout(toastTimeoutId);
    toastTimeoutId = window.setTimeout(() => {
      levelToast.classList.add("is-hidden");
      levelToast.classList.remove("show-level-toast");
    }, 1450);
  }

  function updateLevel() {
    let nextIndex = currentLevelIndex;
    for (let i = 0; i < LEVELS.length; i += 1) {
      if (score >= LEVELS[i].threshold) nextIndex = i;
    }

    if (nextIndex !== currentLevelIndex) {
      currentLevelIndex = nextIndex;
      showLevelToast(getCurrentLevel());
    }

    const current = getCurrentLevel();
    const next = LEVELS[currentLevelIndex + 1];
    levelValue.textContent = String(currentLevelIndex + 1);
    levelName.textContent = current.name;

    if (next) {
      const gainedInLevel = score - current.threshold;
      const neededForNext = next.threshold - current.threshold;
      levelFill.style.width = `${clamp((gainedInLevel / neededForNext) * 100, 0, 100)}%`;
    } else {
      levelFill.style.width = "100%";
    }
  }

  function createFlower() {
    const element = document.createElement("span");
    element.className = "falling-flower";

    const isGolden = Math.random() < 0.085;
    const isRare = !isGolden && Math.random() < 0.08;
    const emoji = isGolden
      ? "🌟"
      : isRare
        ? BONUS_FLOWERS[Math.floor(Math.random() * BONUS_FLOWERS.length)]
        : COMMON_FLOWERS[Math.floor(Math.random() * COMMON_FLOWERS.length)];
    const points = isGolden ? 5 : isRare ? 3 : 1;
    const size = isGolden ? 37 : 27 + Math.random() * 10;
    const maxX = Math.max(8, areaWidth - size - 8);
    const x = 8 + Math.random() * (maxX - 8);
    const level = getCurrentLevel();

    element.textContent = emoji;
    element.classList.toggle("is-golden", isGolden);
    element.classList.toggle("is-bonus", isRare);
    element.style.width = `${size}px`;
    element.style.height = `${size}px`;
    element.style.fontSize = `${size}px`;
    element.style.transform = `translate3d(${x}px, -${size + 8}px, 0)`;
    gameArea.appendChild(element);

    flowers.push({
      element, x, y: -size - 8, size, points,
      speed: level.minSpeed + Math.random() * (level.maxSpeed - level.minSpeed),
      rotation: Math.random() * 40 - 20,
      rotationSpeed: (Math.random() * 100) - 50
    });
  }

  function showCatchFeedback(x, y, points) {
    const pop = document.createElement("span");
    pop.className = points > 1 ? "catch-pop bonus-pop" : "catch-pop";
    pop.textContent = points > 1 ? `+${points} ✨` : "+1 ✿";
    pop.style.left = `${x}px`;
    pop.style.top = `${y}px`;
    catchLayer.appendChild(pop);
    window.setTimeout(() => pop.remove(), 750);
  }

  function catchFlower(flower) {
    score += flower.points;
    scoreValue.textContent = String(score);
    showCatchFeedback(flower.x, Math.max(35, flower.y), flower.points);
    flower.element.remove();

    basket.classList.remove("is-catching");
    void basket.offsetWidth;
    basket.classList.add("is-catching");
    updateLevel();
  }

  function updateFlowers(deltaSeconds) {
    const basketLeft = basketCenter - BASKET_WIDTH / 2;
    const basketRight = basketCenter + BASKET_WIDTH / 2;
    const basketTop = areaHeight - BASKET_HEIGHT - BASKET_BOTTOM;

    for (let index = flowers.length - 1; index >= 0; index -= 1) {
      const flower = flowers[index];
      flower.y += flower.speed * deltaSeconds;
      flower.rotation += flower.rotationSpeed * deltaSeconds;
      flower.element.style.transform =
        `translate3d(${flower.x}px, ${flower.y}px, 0) rotate(${flower.rotation}deg)`;

      const flowerLeft = flower.x + 4;
      const flowerRight = flower.x + flower.size - 4;
      const flowerBottom = flower.y + flower.size - 4;
      const flowerTop = flower.y + 4;
      const overlapsBasketHorizontally = flowerRight > basketLeft + 5 && flowerLeft < basketRight - 5;
      const overlapsBasketVertically = flowerBottom >= basketTop + 7 && flowerTop <= basketTop + BASKET_HEIGHT;

      if (overlapsBasketHorizontally && overlapsBasketVertically) {
        catchFlower(flower);
        flowers.splice(index, 1);
      } else if (flower.y > areaHeight + flower.size) {
        flower.element.remove();
        flowers.splice(index, 1);
      }
    }
  }

  function updateHud() {
    const remaining = Math.max(0, GAME_DURATION - elapsed);
    timeValue.textContent = String(Math.ceil(remaining));
    timerBar.style.width = `${(remaining / GAME_DURATION) * 100}%`;
    timerBar.classList.toggle("is-low", remaining <= 15);
  }

  function finishGame() {
    if (!running) return;
    running = false;

    if (animationFrameId !== null) {
      cancelAnimationFrame(animationFrameId);
      animationFrameId = null;
    }

    window.clearTimeout(toastTimeoutId);
    flowers.forEach(flower => flower.element.remove());
    flowers = [];
    catchLayer.replaceChildren();
    levelToast.classList.add("is-hidden");

    const reward = getCurrentLevel();
    resultBouquet.src = reward.bouquet;
    resultBouquet.alt = `${reward.bouquetName} flower bouquet`;
    resultBouquetName.textContent = reward.bouquetName;
    resultScore.textContent = `You collected ${score} points and reached Level ${currentLevelIndex + 1}: ${reward.name}.`;
    resultMessage.textContent = score === 0
      ? "A little garden still has a bouquet for you. You always win here. 💗"
      : `You made it to ${reward.name}. This bouquet is your reward. You always win here. 💗`;

    resultOverlay.classList.remove("is-hidden");
    playAgainButton.focus({ preventScroll: true });
  }

  function gameLoop(now) {
    if (!running) return;
    const deltaSeconds = Math.min((now - lastFrameTime) / 1000, 0.05);
    lastFrameTime = now;
    elapsed += deltaSeconds;

    if (keyboardDirection !== 0) {
      basketCenter += keyboardDirection * 390 * deltaSeconds;
      basketCenter = clamp(basketCenter, BASKET_WIDTH / 2, areaWidth - BASKET_WIDTH / 2);
      positionBasket();
    }

    spawnElapsed += deltaSeconds;
    const spawnEvery = getCurrentLevel().spawnEvery;
    while (spawnElapsed >= spawnEvery) {
      spawnElapsed -= spawnEvery;
      createFlower();
    }

    updateFlowers(deltaSeconds);
    updateHud();

    if (elapsed >= GAME_DURATION) {
      finishGame();
      return;
    }

    animationFrameId = requestAnimationFrame(gameLoop);
  }

  function startGame() {
    if (animationFrameId !== null) cancelAnimationFrame(animationFrameId);
    window.clearTimeout(toastTimeoutId);

    flowers.forEach(flower => flower.element.remove());
    flowers = [];
    catchLayer.replaceChildren();

    score = 0;
    elapsed = 0;
    spawnElapsed = 0;
    keyboardDirection = 0;
    currentLevelIndex = 0;
    running = true;

    scoreValue.textContent = "0";
    timeValue.textContent = String(GAME_DURATION);
    timerBar.style.width = "100%";
    timerBar.classList.remove("is-low");
    resultOverlay.classList.add("is-hidden");
    levelToast.classList.add("is-hidden");
    levelToast.classList.remove("show-level-toast");
    levelValue.textContent = "1";
    levelName.textContent = LEVELS[0].name;
    levelFill.style.width = "0%";

    measureGameArea();
    basket.classList.remove("is-catching");
    lastFrameTime = performance.now();
    animationFrameId = requestAnimationFrame(gameLoop);
  }

  function showGame() {
    introScreen.classList.add("is-hidden");
    gameScreen.classList.remove("is-hidden");
    measureGameArea();
    startGame();
  }

  startButton.addEventListener("click", showGame);
  playAgainButton.addEventListener("click", startGame);

  // Mouse, touch and pen controls.
  gameArea.addEventListener("pointerdown", event => {
    if (event.target.closest(".result-overlay")) return;
    setBasketFromPointer(event);
  });

  gameArea.addEventListener("pointermove", event => {
    if (event.pointerType === "mouse" || event.buttons > 0 || event.pointerType === "touch") {
      setBasketFromPointer(event);
    }
  });

  // Keyboard controls: arrows or A / D.
  window.addEventListener("keydown", event => {
    if (!running) return;
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "a", "d"].includes(key)) {
      event.preventDefault();
      keyboardDirection = (key === "arrowleft" || key === "a") ? -1 : 1;
    }
  });

  window.addEventListener("keyup", event => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "a", "d"].includes(key)) keyboardDirection = 0;
  });

  window.addEventListener("blur", () => { keyboardDirection = 0; });

  window.addEventListener("resize", () => {
    if (!gameScreen.classList.contains("is-hidden")) measureGameArea();
  });
})();
