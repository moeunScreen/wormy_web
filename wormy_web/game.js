(() => {
  "use strict";

  const WIDTH = 640;
  const HEIGHT = 480;
  const CELL = 20;
  const COLS = WIDTH / CELL;
  const ROWS = HEIGHT / CELL;
  const FPS = 8;
  const HEAD = 0;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayMessage = document.getElementById("overlayMessage");
  const startBtn = document.getElementById("startBtn");

  const SUPABASE_URL = "https://pmtzaserwnrhcejtweqb.supabase.co";
  const SUPABASE_KEY = "sb_publishable_kCnJQisB20Jr_MPbVmiv5w_eQ86CeBK";
  const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

  const COLORS = {
    black: "#000000",
    red: "#ff0000",
    green: "#00ff00",
    darkGreen: "#009b00",
    darkGray: "#282828",
    white: "#ffffff"
  };

  const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };

  let worm, direction, apple, score;
  let running = false;
  let gameOver = false;
  let lastStep = 0;
  let animationId = null;
  let queuedDirection = null;
 async function login(nickname = null) {

    let { data: { session } } =
        await supabaseClient.auth.getSession();

    if (!session) {
        const { data, error } =
            await supabaseClient.auth.signInAnonymously();

        if (error) {
            alert("로그인 실패: " + error.message);
            return;
        }

        session = data.session;
    }

    const user = session.user;

    console.log("로그인 성공:", user.id);

    // 기존 플레이어 정보 조회
    const { data: player, error: selectError } =
        await supabaseClient
            .from("players")
            .select("nickname")
            .eq("id", user.id)
            .maybeSingle();

    if (selectError) {
        alert("플레이어 조회 실패: " + selectError.message);
        return;
    }

    if (player) {
        // 기존 사용자라면 저장된 닉네임 사용
        console.log("기존 닉네임:", player.nickname);
        alert(`${player.nickname}님 환영합니다!`);

    } else if (nickname) {
          // 신규 UUID → 닉네임 등록
          const cleanNickname = nickname.trim();

          const { data: newPlayer, error: insertError } =
              await supabaseClient
                  .from("players")
                  .insert({
                      id: user.id,
                      nickname: cleanNickname
                  })
                  .select()
                  .single();

          if (insertError) {
              alert("닉네임 등록 실패: " + insertError.message);
              return;
          }

          console.log("신규 사용자:", newPlayer.nickname);
          alert(`${newPlayer.nickname}님 환영합니다!`);
        }else {
        alert("게스트로 시작합니다!");
    }

    document.getElementById("userMenu").style.display = "none";
    document.querySelector(".game-layout").style.display = "block";

    startGame();
}
async function saveScore(score) {
    const { data, error } =
        await supabaseClient.functions.invoke(
            "save-score",
            {
                body: { score }
            }
        );

    if (error) {
        console.error("점수 저장 실패:", error);
        if (error.context) {
                console.error(
                    "서버 응답:",
                    await error.context.clone().text()
                );
        }
         return;
      }

        console.log("서버 응답 데이터:", data);

        if (!data?.success) {
        console.error("점수 저장 실패:", data);
        return;
    }

    console.log("점수 저장 성공:", data);
}

  function randomLocation() {
    return {
      x: Math.floor(Math.random() * COLS),
      y: Math.floor(Math.random() * ROWS)
    };
  }

  function placeApple() {
    let location;
    do {
      location = randomLocation();
    } while (worm.some(segment => segment.x === location.x && segment.y === location.y));
    return location;
  }

  function startGame() {
    const startX = Math.floor(Math.random() * (COLS - 10)) + 5;
    const startY = Math.floor(Math.random() * (ROWS - 10)) + 5;

    worm = [
      { x: startX, y: startY },
      { x: startX - 1, y: startY },
      { x: startX - 2, y: startY }
    ];
    direction = "right";
    queuedDirection = null;
    score = 0;
    apple = placeApple();
    running = true;
    gameOver = false;
    lastStep = 0;
    scoreEl.textContent = score;
    overlay.classList.add("hidden");

    if (animationId !== null) cancelAnimationFrame(animationId);
    animationId = requestAnimationFrame(loop);
    draw();
  }

  function setDirection(next) {
    if (!running || !DIRECTIONS[next]) return;
    const current = DIRECTIONS[direction];
    const requested = DIRECTIONS[next];
    // 진행 방향의 정반대로는 즉시 꺾을 수 없습니다.
    if (current.x + requested.x === 0 && current.y + requested.y === 0) return;
    queuedDirection = next;
  }

  function update() {
    if (queuedDirection) {
      direction = queuedDirection;
      queuedDirection = null;
    }

    const vector = DIRECTIONS[direction];
    const head = worm[HEAD];
    const newHead = { x: head.x + vector.x, y: head.y + vector.y };

    // 화면 경계 충돌
    if (newHead.x < 0 || newHead.x >= COLS || newHead.y < 0 || newHead.y >= ROWS) {
      endGame();
      return;
    }

    const eating = newHead.x === apple.x && newHead.y === apple.y;
    // 사과를 먹지 않는 경우 꼬리가 이동하므로 마지막 칸은 충돌 검사에서 제외합니다.
    const bodyToCheck = eating ? worm : worm.slice(0, -1);
    if (bodyToCheck.some(segment => segment.x === newHead.x && segment.y === newHead.y)) {
      endGame();
      return;
    }

    worm.unshift(newHead);
    if (eating) {
      score = worm.length - 3;
      scoreEl.textContent = score;
      apple = placeApple();
    } else {
      worm.pop();
    }
  }

  function endGame() {
    running = false;
    gameOver = true;
    showOverlay("Game Over", `사과 ${score}개를 먹었어요.`, "다시 시작");
    saveScore(score);
  }

  function showOverlay(title, message, buttonText) {
    overlayTitle.textContent = title;
    overlayMessage.textContent = message;
    startBtn.textContent = buttonText;
    overlay.classList.remove("hidden");
  }

  function drawGrid() {
    ctx.strokeStyle = COLORS.darkGray;
    ctx.lineWidth = 1;
    for (let x = 0; x < WIDTH; x += CELL) {
      ctx.beginPath();
      ctx.moveTo(x + .5, 0);
      ctx.lineTo(x + .5, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y < HEIGHT; y += CELL) {
      ctx.beginPath();
      ctx.moveTo(0, y + .5);
      ctx.lineTo(WIDTH, y + .5);
      ctx.stroke();
    }
  }

  function drawWorm() {
    worm.forEach((segment, index) => {
      const x = segment.x * CELL;
      const y = segment.y * CELL;
      ctx.fillStyle = COLORS.darkGreen;
      ctx.fillRect(x, y, CELL, CELL);
      ctx.fillStyle = COLORS.green;
      ctx.fillRect(x + 4, y + 4, CELL - 8, CELL - 8);

      if (index === HEAD) {
        // 진행 방향에 따라 눈 위치를 바꿉니다.
        ctx.fillStyle = "#06210b";
        const eyes = direction === "left" ? [[5, 5], [5, 13]]
          : direction === "right" ? [[13, 5], [13, 13]]
          : direction === "up" ? [[5, 5], [13, 5]]
          : [[5, 13], [13, 13]];
        eyes.forEach(([ex, ey]) => ctx.fillRect(x + ex, y + ey, 3, 3));
      }
    });
  }

  function drawApple() {
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(apple.x * CELL, apple.y * CELL, CELL, CELL);
    ctx.fillStyle = "#ff7777";
    ctx.fillRect(apple.x * CELL + 4, apple.y * CELL + 4, 5, 5);
  }

  function draw() {
    ctx.fillStyle = COLORS.black;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    drawGrid();
    if (apple) drawApple();
    if (worm) drawWorm();
  }

  function loop(timestamp) {
    if (!running) return;
    if (!lastStep) lastStep = timestamp;
    if (timestamp - lastStep >= 1000 / FPS) {
      update();
      draw();
      lastStep = timestamp;
    }
    if (running) animationId = requestAnimationFrame(loop);
  }

  function handleKey(event) {
    if (!event || typeof event.key !== "string") return;
    const key = event.key.toLowerCase();
    const map = {
      arrowup: "up", w: "up",
      arrowdown: "down", s: "down",
      arrowleft: "left", a: "left",
      arrowright: "right", d: "right"
    };
    if (map[key]) {
      event.preventDefault();
      if (!running && !gameOver) startGame();
      else setDirection(map[key]);
    } else if (key === "enter" || key === " ") {
      if (!running) startGame();
    } else if (key === "escape") {
      if (running) {
        running = false;
        showOverlay("Paused", "게임이 일시정지됐어요.", "계속하기");
        startBtn.onclick = () => {
          running = true;
          lastStep = 0;
          overlay.classList.add("hidden");
          animationId = requestAnimationFrame(loop);
          startBtn.onclick = null;
        };
      }
    }
  }

  document.addEventListener("keydown", handleKey);
  startBtn.addEventListener("click", startGame);
  document.getElementById("restartBtn").addEventListener("click", startGame);

  document.getElementById("nicknameStartBtn")
    .addEventListener("click", () => {
        const nickname = document
            .getElementById("nicknameInput")
            .value.trim();

        if (!nickname) {
            alert("닉네임을 입력해 주세요.");
            return;
        }

        login(nickname);
    });

  document.getElementById("guestStartBtn")
      .addEventListener("click", () => {
          login();
      });

  document.querySelectorAll("[data-dir]").forEach(button => {
    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      if (!running && !gameOver) startGame();
      setDirection(button.dataset.dir);
    });
  });

  // 초기 화면
  worm = [];
  apple = { x: 15, y: 10 };
  draw();
})();
