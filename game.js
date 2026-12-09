(() => {
  "use strict";

  const WIDTH = 640;
  const HEIGHT = 480;
  const CELL = 20;
  const COLS = WIDTH / CELL;
  const ROWS = HEIGHT / CELL;

  const HEAD = 0;

  const screen = document.getElementById("gameOverScreen");

  const canvas = document.getElementById("gameCanvas");
  const gameOverScreen = document.getElementById("gameOverScreen");


  const ctx = canvas.getContext("2d");
  const scoreEl = document.getElementById("score");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlayMessage = document.getElementById("overlayMessage");
  const startBtn = document.getElementById("startBtn");
  const restartbtn = document.getElementById("restartBtn");

  const SUPABASE_URL = "https://pmtzaserwnrhcejtweqb.supabase.co";
  const SUPABASE_KEY = "sb_publishable_kCnJQisB20Jr_MPbVmiv5w_eQ86CeBK";
  window.supabaseClient = window.supabase.createClient(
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
  let worm_state;
  let ghost = {exist:false,x:13,y:5};
  let running = false;
  let gameOver = false;
  let lastStep = 0;
  let animationId = null;
  let queuedDirection = null;
  let currentUserId = null;
  let FPS = 8;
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
    currentUserId = user.id;

    console.log("로그인 성공:", user.id);

    const cleanNickname = nickname?.trim();

    // 닉네임이 있으면 등록 또는 갱신
    if (cleanNickname) {

        const { data: player, error } =
            await supabaseClient
                .from("players")
                .upsert({
                    id: user.id,
                    nickname: cleanNickname
                }, {
                    onConflict: "id"
                })
                .select()
                .single();

        if (error) {
            alert("닉네임 등록 실패: " + error.message);
            return;
        }

        console.log("플레이어 등록:", player.nickname);

    } else {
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
      if(score > 30){
        if(location.y===0||location.y===ROWS-1||location.x===0||location.x===COLS-1){
          location = randomLocation();
        }
      }
    } while (worm.some(segment => segment.x === location.x && segment.y === location.y));
    return location;
  }

  function placeGhost(){
    let x;
    let y;
    do{
      x = Math.floor(Math.random()*COLS);
      y = Math.floor(Math.random()*ROWS);
    } while(worm.some(segment => segment.x === x && segment.y === y));
    return {exist:true,x:x,y:y} 
  }


  //게임스타트
  async function startGame() {

    if (gameOver) {
        await sleep(300);
    }
  //document.getElementById("gameInfo").style.display = "";
  //document.getElementById("gameHud").style.display = "";
  //document.getElementById("gameInfoText").style.display="";

    const startX = Math.floor(Math.random() * (COLS - 10)) + 5;
    const startY = Math.floor(Math.random() * (ROWS - 10)) + 5;

    worm = [
      { x: startX, y: startY },
      { x: startX - 1, y: startY },
      { x: startX - 2, y: startY }
    ];
    worm_state = [{ghost : true}];
    direction = "right";
    queuedDirection = null;
    score = 0;
    apple = placeApple();
    running = true;
    gameOver = false;
    lastStep = 0;
    scoreEl.textContent = score;
    overlay.classList.add("hidden");
    gameOverScreen.style.display = "none";

    if (animationId !== null) cancelAnimationFrame(animationId);
    animationId = requestAnimationFrame(loop);
    console.log("게임 시작 함수 실행")
    draw();
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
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
    const ghost_eating = ghost.exist && newHead.x === ghost.x && newHead.y === ghost.y;
      if(ghost_eating){
      worm_state.ghost = true;
      document.getElementById("ghost").textContent = ":👻";
      ghost.exist = false;
    }

    const bodyToCheck = eating ? worm : worm.slice(0, -1);
    if (bodyToCheck.some(segment => segment.x === newHead.x && segment.y === newHead.y)) {
      if (worm_state.ghost) {
        worm_state.ghost = false;
        document.getElementById("ghost").textContent = ":없음";
      }else{
        endGame();
        return;
      }
    }

    worm.unshift(newHead);
    if (eating) {
      score = worm.length - 3;
      scoreEl.textContent = score;
      apple = placeApple();

      //사과를 먹을때마다 10% 확률로 유령 생성
      if(!ghost.exist && !worm_state.ghost){
        if(Math.random()<0.1){
          ghost = placeGhost();
        }
      }
    } else {
      worm.pop();
    }
  }

  // 게임오버
  async function endGame() {
    running = false;
    gameOver = true;

     // 기존 오버레이 숨기기
    const overlay = document.getElementById("overlay");
    if (overlay) {
        overlay.style.display = "none";
    }

    // 기존 재시작 버튼 숨기기
    restartbtn.style.display = "none";
    //document.getElementById("gameInfo").style.display = "none";
    //document.getElementById("gameHud").style.display = "none";
     // document.getElementById("gameInfoText").style.display="none";

    // 점수 저장
    await saveScore(score);

    // 새 게임 오버 화면 표시
    await showGameOver(score);
  }

  //게임오버화면
  async function showGameOver(finalScore) {
    const screen = document.getElementById("gameOverScreen");
    screen.style.display = "flex";
    screen.style.visibility = "visible";
    screen.style.opacity = "1";
      // 이번 판 점수
    document.getElementById("finalScore").textContent =
        `${finalScore}점`;

      // 전체 랭킹 조회
    const { data: rankings, error } = await supabaseClient
        .from("rankings")
        .select("player_id, best_score")
        .order("best_score", { ascending: false });

    if (error) {
        console.error("랭킹 조회 실패:", error);
        return;
    }

    // 내 랭킹 찾기
    const myIndex = rankings.findIndex(
        player => player.player_id === currentUserId
    );

    const myScore = myIndex >= 0
        ? rankings[myIndex].best_score
        : 0;

    const myPosition = myIndex >= 0
        ? myIndex + 1
        : "-";

    document.getElementById("bestScore").textContent =
        `최고 점수: ${myScore}점 / 순위: ${myPosition}위`;

    await loadRanking("ranking");
  
}

  function showOverlay(title, message, buttonText) {
    overlayTitle.textContent = title;
    overlayMessage.textContent = message;
    startBtn.textContent = buttonText;

    overlay.style.display = "grid";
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

function drawGhost() {
  const x = ghost.x * CELL;
  const y = ghost.y * CELL;

  // 유령 몸통
  ctx.fillStyle = "#e8e8ff";
  ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);

  // 눈
  ctx.fillStyle = "#33334d";
  ctx.fillRect(x + 5, y + 7, 3, 4);
  ctx.fillRect(x + 12, y + 7, 3, 4);
}


  function draw() {
    ctx.fillStyle = COLORS.black;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    drawGrid();
    if (apple) drawApple();
    if (ghost.exist) drawGhost();
    if (worm) drawWorm();
  }

  function loop(timestamp) {
    if (!running) return;
    if (!lastStep) lastStep = timestamp;
     // 사과 먹은 개수에 따른 속도 증가
    if(score >= 40) FPS = 25;
    else if (score >= 30) FPS = 17;
    else if (score >= 20) FPS = 13;
    else if (score >= 8) FPS = 11;
    else FPS = 10;
      if (timestamp - lastStep >= 1000 / FPS) {
      update();
      draw();
      lastStep = timestamp;
    }
    if (running) animationId = requestAnimationFrame(loop);
  }

  let paused = false;

  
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
      if (!running && !gameOver && !paused) startGame();
      else if(running) setDirection(map[key]);
    } else if (key === "e") {
        if (running) {
        running = false;
        paused = true;
        showOverlay("Paused", "게임이 일시정지됐어요.\ne키로 계속하기", "계속하기");
      } else if(paused){
        paused = false;
        running = true;
        lastStep = 0;
           overlay.style.display = "none";
          overlay.classList.add("hidden");
        animationId = requestAnimationFrame(loop);
      }
        return;
    }

    if (key === " " || key === "spacebar") {
        console.log("스페이스 감지");

        if (gameOver) {
            event.preventDefault();
            startGame();
        }
        return;
    }


      }

  document.addEventListener("keydown", handleKey);
  startBtn.addEventListener("click", startGame);
  document.getElementById("restartBtn").addEventListener("click", startGame);
  document.getElementById("gameOverRestartBtn").onclick = () => {
    document.getElementById("gameOverScreen").style.display = "none";

    // 기존 새 게임 버튼의 이벤트 재사용
    restartbtn.click();
    };
document.getElementById("homeBtn").addEventListener("click", () => {
    location.href = "index.html";
});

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
  ghost = { exist:false,x:999,y:999};
  draw();
})();
