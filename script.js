(() => {
    // ==========================================
    // GAME CONFIGURATION
    // ==========================================

    const CONFIG = Object.freeze({
        canvas: {
            width: 800,
            height: 520
        },
        player: {
            radius: 11,
            speed: 190
        },
        movement: {
            diagonalScale: 0.7071
        },
        animation: {
            walkCycleSpeed: 12
        },
        guards: {
            visionHalfAngle: 0.48
        },
        timing: {
            maxFrameDelta: 0.04
        },
        interaction: {
            terminalRadius: 34
        },
        effects: {
            terminalParticleCount: 22
        }
    });

    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const $ = id => document.getElementById(id);

    const W = CONFIG.canvas.width;
    const H = CONFIG.canvas.height;

    let level = 1;
    let running = false;
    let ended = false;
    let paused = false;
    let last = 0;
    let elapsed = 0;
    let score = 0;
    // Game settings
    let soundEnabled = localStorage.getItem('shadowAgentSound') !== 'false';

    let difficulty =
        localStorage.getItem('shadowAgentDifficulty') || 'normal';

    let movementSpeed =
        Number(localStorage.getItem('shadowAgentSpeed')) || 190;
    let highScore = Number(localStorage.getItem('shadowAgentHighScore')) || 0;
    let keys = {};
    let caughtFlash = 0;
    let collisionFlash = 0;

    let terminals = [];
    let guards = [];
    let walls = [];
    let blockers = [];
    let particles = [];

    let player = {
        x: 65,
        y: 455,
        r: CONFIG.player.radius,
        speed: CONFIG.player.speed,
        facing: -Math.PI / 2,
        walking: 0
    };

    let timer = 0;

    // ==========================================
    // LEVEL CONFIGURATION
    // ==========================================

    const maps = {
        1: {
            time: 0,
            spawn: [65, 455],
            terms: [[680, 85], [680, 445]],
            walls: [
                [180, 90, 38, 250],
                [350, 0, 38, 170],
                [350, 300, 38, 220],
                [520, 120, 38, 280],
                [80, 250, 150, 30]
            ],
            guards: [
                { x: 285, y: 260, range: 210, angle: -0.1, dir: 1, speed: 0.75 },
                { x: 610, y: 260, range: 185, angle: Math.PI, dir: -1, speed: 0.55 }
            ],
            blockers: []
        },
        2: {
            time: 105,
            spawn: [65, 455],
            terms: [[700, 75], [700, 450]],
            walls: [
                [155, 0, 35, 190],
                [155, 285, 35, 235],
                [300, 105, 35, 310],
                [465, 0, 35, 175],
                [465, 310, 35, 210],
                [610, 130, 35, 250],
                [250, 0, 100, 28],
                [535, 490, 130, 28]
            ],
            guards: [
                { x: 260, y: 255, range: 245, angle: 0, dir: 1, speed: 1.05 },
                { x: 565, y: 250, range: 235, angle: Math.PI, dir: -1, speed: 0.9 }
            ],
            blockers: [
                { x: 240, y: 215, w: 92, h: 18, axis: 'x', min: 205, max: 390, speed: 80, dir: 1 },
                { x: 525, y: 275, w: 18, h: 100, axis: 'y', min: 205, max: 365, speed: 65, dir: 1 }
            ]
        },
        3: {
            time: 90,
            spawn: [65, 455],
            terms: [[730, 75], [730, 445]],
            walls: [
                [140, 0, 35, 275],
                [140, 350, 35, 170],
                [285, 105, 35, 310],
                [430, 0, 35, 225],
                [430, 305, 35, 215],
                [575, 95, 35, 330],
                [235, 0, 90, 25],
                [505, 495, 105, 25]
            ],
            guards: [
                { x: 245, y: 85, range: 205, angle: 0.5, dir: 1, speed: 1.15 },
                { x: 385, y: 420, range: 220, angle: Math.PI, dir: -1, speed: 1.25 },
                { x: 665, y: 255, range: 190, angle: Math.PI / 2, dir: 1, speed: 1.0 }
            ],
            blockers: [
                { x: 190, y: 300, w: 90, h: 18, axis: 'x', min: 185, max: 365, speed: 105, dir: 1 },
                { x: 485, y: 235, w: 18, h: 105, axis: 'y', min: 180, max: 375, speed: 90, dir: 1 },
                { x: 610, y: 80, w: 75, h: 16, axis: 'x', min: 590, max: 740, speed: 75, dir: -1 }
            ]
        }
    };

    // ==========================================
    // RESET AND INITIALIZATION
    // ==========================================
    function showMissionBriefing(n) {
        const briefings = {
            1: {
                title: 'MISSION 01 — TRAINING',
                description: 'Learn the basics of infiltration. Avoid guard detection and access both amber terminals.',
                button: 'START TRAINING'
            },
            2: {
                title: 'MISSION 02 — INFILTRATION',
                description: 'Enter Facility B. Moving blockers and faster patrols make this mission more challenging. Time limit: 105 seconds.',
                button: 'START INFILTRATION'
            },
            3: {
                title: 'MISSION 03 — FINAL ZONE',
                description: 'Face three guards, faster moving blockers and a 90-second countdown. Access both terminals and complete your extraction.',
                button: 'START FINAL MISSION'
            }
        };

        const briefing = briefings[n];

        showModal(
            briefing.title,
            briefing.description,
            briefing.button,
            () => {
                $('overlay').classList.add('hidden');
                running = true;
                setMissionStatus('IN PROGRESS', '#73e4b4');
                last = performance.now();
                requestAnimationFrame(loop);
            }
        );
    }

    function reset(n = 1) {
        level = n;
        const m = maps[n];

        player = {
            x: m.spawn[0],
            y: m.spawn[1],
            r: CONFIG.player.radius,
            speed: movementSpeed,
            facing: -Math.PI / 2,
            walking: 0
        };

        particles = [];

        terminals = m.terms.map(([x, y]) => ({
            x,
            y,
            done: false,
            activation: 0
        }));

        walls = m.walls.map(a => ({
            x: a[0],
            y: a[1],
            w: a[2],
            h: a[3]
        }));

        guards = m.guards.map(g => ({ ...g }));
        const difficultyMultiplier = {
            easy: 0.7,
            normal: 1,
            hard: 1.4
        };

        guards.forEach(g => {
            g.speed *= difficultyMultiplier[difficulty] || 1;
        });
        blockers = m.blockers.map(b => ({ ...b }));

        timer = n === 1 ? 0 : m.time;
        elapsed = 0;
        running = false;
        setMissionStatus('READY', '#73e4b4');
        ended = false;
        paused = false;
        last = performance.now();

        $('overlay').classList.add('hidden');
        $('level').textContent = String(level).padStart(2, '0') + ' / 03';

        $('message').textContent =
            n === 1
                ? 'Training: reach both amber terminals. Use walls to break the red sight beams.'
                : n === 2
                    ? 'Infiltration: moving blockers cross patrol lanes. Watch the guard cones and time your crossings.'
                    : 'Final zone: three guards, faster moving cover and a 90-second clock. Reach both terminals to extract.';

        $('status').textContent =
            n === 1
                ? 'Training room active. No time pressure.'
                : n === 2
                    ? 'Facility B active. 105-second limit.'
                    : 'Final zone active. 90-second limit. Three guards on patrol.';

        updateHud();
        showMissionBriefing(n);
    }

    // ==========================================
    // HUD
    // ==========================================

    function updateHud() {
        $('time').textContent = level === 1 ? '∞' : Math.ceil(timer) + 's';

        $('score').textContent = String(score).padStart(4, '0');

        // Update and save high score
        if (score > highScore) {
            highScore = score;
            localStorage.setItem('shadowAgentHighScore', highScore);
        }

        $('highScore').textContent = String(highScore).padStart(4, '0');

        $('terminals').textContent =
            terminals.filter(t => t.done).length + ' / 2';
    }

    // ==========================================
    // COLLISION DETECTION
    // ==========================================

    function rectHit(x, y, r, b) {
        const qx = Math.max(b.x, Math.min(x, b.x + b.w));
        const qy = Math.max(b.y, Math.min(y, b.y + b.h));

        return (x - qx) ** 2 + (y - qy) ** 2 < r * r;
    }

    function blocked(x, y) {
        return (
            x - player.r < 8 ||
            x + player.r > W - 8 ||
            y - player.r < 8 ||
            y + player.r > H - 8 ||
            walls.some(b => rectHit(x, y, player.r, b)) ||
            blockers.some(b => rectHit(x, y, player.r, b))
        );
    }

    // ==========================================
    // GUARD VISIBILITY
    // ==========================================

    function segmentRect(x1, y1, x2, y2, b) {
        const steps = 28;

        for (let i = 1; i < steps; i++) {
            const t = i / steps;
            const x = x1 + (x2 - x1) * t;
            const y = y1 + (y2 - y1) * t;

            if (
                x >= b.x &&
                x <= b.x + b.w &&
                y >= b.y &&
                y <= b.y + b.h
            ) {
                return true;
            }
        }

        return false;
    }

    function seenBy(g) {
        const dx = player.x - g.x;
        const dy = player.y - g.y;
        const d = Math.hypot(dx, dy);
        const a = Math.atan2(dy, dx);

        const diff = Math.atan2(
            Math.sin(a - g.angle),
            Math.cos(a - g.angle)
        );

        if (
            d > g.range ||
            Math.abs(diff) > CONFIG.guards.visionHalfAngle
        ) {
            return false;
        }

        return (
            !walls.some(b =>
                segmentRect(g.x, g.y, player.x, player.y, b)
            ) &&
            !blockers.some(b =>
                segmentRect(g.x, g.y, player.x, player.y, b)
            )
        );
    }

    // ==========================================
    // PLAYER MOVEMENT
    // ==========================================

    function move(dt) {
        let dx = 0;
        let dy = 0;

        if (keys.w || keys.arrowup) dy--;
        if (keys.s || keys.arrowdown) dy++;
        if (keys.a || keys.arrowleft) dx--;
        if (keys.d || keys.arrowright) dx++;

        if (dx && dy) {
            dx *= CONFIG.movement.diagonalScale;
            dy *= CONFIG.movement.diagonalScale;
        }

        if (dx || dy) {
            player.facing = Math.atan2(dy, dx);

            // Commit 10: configurable walking animation speed
            player.walking += dt * CONFIG.animation.walkCycleSpeed;
        } else {
            player.walking = 0;
        }

        const nx = player.x + dx * player.speed * dt;
        const ny = player.y + dy * player.speed * dt;

        if (!blocked(nx, player.y)) {
            player.x = nx;
        } else if (dx !== 0) {
            collisionFlash = 0.12;
        }

        if (!blocked(player.x, ny)) {
            player.y = ny;
        } else if (dy !== 0) {
            collisionFlash = 0.12;
        }
    }

    // ==========================================
    // GAME UPDATE
    // ==========================================

    function update(dt) {
        if (!running) return;

        elapsed += dt;
        terminals.forEach(t => {
            if (t.done && t.activation < 1) {
                t.activation = Math.min(1, t.activation + dt * 2);
            }
        });

        particles = particles.filter(p => p.life > 0);

        particles.forEach(p => {
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;
        });

        if (level >= 2) {
            timer -= dt;

            if (timer <= 0) {
                timer = 0;
                finish(false, 'TIME EXPIRED — mission compromised.');
                return;
            }
        }

        move(dt);

        guards.forEach(g => {
            g.angle += g.dir * g.speed * dt;

            if (g.angle > Math.PI * 1.25) {
                g.dir = -1;
            } else if (g.angle < -Math.PI * 0.25) {
                g.dir = 1;
            }
        });

        blockers.forEach(b => {
            if (b.axis === 'x') {
                b.x += b.dir * b.speed * dt;

                if (b.x < b.min || b.x + b.w > b.max) {
                    b.dir *= -1;
                    b.x = Math.max(
                        b.min,
                        Math.min(b.x, b.max - b.w)
                    );
                }
            } else {
                b.y += b.dir * b.speed * dt;

                if (b.y < b.min || b.y + b.h > b.max) {
                    b.dir *= -1;
                    b.y = Math.max(
                        b.min,
                        Math.min(b.y, b.max - b.h)
                    );
                }
            }
        });

        if (guards.some(seenBy)) {
            caughtFlash = 0.25;
            playDetectionSound();
            finish(false, 'DETECTED — a guard spotted you.');
            return;
        }

        caughtFlash = Math.max(0, caughtFlash - dt);
        collisionFlash = Math.max(0, collisionFlash - dt);

        updateHud();
    }

    // ==========================================
    // TERMINAL INTERACTION
    // ==========================================

    function interact() {
        if (!running) return;

        const t = terminals.find(t =>
            !t.done &&
            Math.hypot(player.x - t.x, player.y - t.y) <
            CONFIG.interaction.terminalRadius
        );

        if (!t) {
            $('status').textContent =
                'Move closer to an amber terminal to access it.';
            return;
        }

        t.done = true;
        playTerminalSound();
        t.activation = 0;

        for (
            let i = 0;
            i < CONFIG.effects.terminalParticleCount;
            i++
        ) {
            const a = Math.random() * Math.PI * 2;
            const v = 35 + Math.random() * 100;

            particles.push({
                x: t.x,
                y: t.y,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v,
                life: 0.45 + Math.random() * 0.45,
                max: 0.9,
                size: 1.5 + Math.random() * 2.5,
                color: ['#9dffd4', '#71ffc0', '#d8fff0'][
                    Math.floor(Math.random() * 3)
                ]
            });
        }

        score += level === 1 ? 500 : level === 2 ? 750 : 1000;

        updateHud();

        if (terminals.every(t => t.done)) {
            score += level === 1 ? 500 : level === 2 ? 1000 : 1500;

            updateHud();

            if (level === 1) {
                running = false;

                $('status').textContent =
                    'Training complete. Level 2 unlocked.';

                showModal(
                    'TRAINING COMPLETE',
                    'Both terminals accessed. Level 2 adds moving blockers, faster patrols and a 105-second mission clock.',
                    'START LEVEL 2',
                    () => reset(2)
                );
            } else if (level === 2) {
                running = false;

                $('status').textContent =
                    'Facility B cleared. Final zone unlocked.';

                showModal(
                    'LEVEL 2 COMPLETE',
                    'Facility B is secure. The final zone has three guards, faster moving blockers and only 90 seconds.',
                    'START LEVEL 3',
                    () => reset(3)
                );
            } else {
                finish(
                    true,
                    'Final zone cleared. All three operations completed. Extraction successful.'
                );
            }
        }
    }
    // ==========================================
    // SOUND EFFECTS
    // ==========================================

    function playDetectionSound() {
        if (!soundEnabled) return;
        function playTerminalSound() {
            if (!soundEnabled) return;
            const audioContext = new (
                window.AudioContext || window.webkitAudioContext
            )();

            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();

            oscillator.type = 'sine';

            oscillator.frequency.setValueAtTime(
                520,
                audioContext.currentTime
            );

            oscillator.frequency.exponentialRampToValueAtTime(
                1040,
                audioContext.currentTime + 0.25
            );

            gain.gain.setValueAtTime(0.0001, audioContext.currentTime);

            gain.gain.exponentialRampToValueAtTime(
                0.15,
                audioContext.currentTime + 0.03
            );

            gain.gain.exponentialRampToValueAtTime(
                0.0001,
                audioContext.currentTime + 0.35
            );

            oscillator.connect(gain);
            gain.connect(audioContext.destination);

            oscillator.start();
            oscillator.stop(audioContext.currentTime + 0.35);

            oscillator.onended = () => audioContext.close();
        }
        const audioContext = new (
            window.AudioContext || window.webkitAudioContext
        )();

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = 'sawtooth';
        oscillator.frequency.setValueAtTime(880, audioContext.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(
            220,
            audioContext.currentTime + 0.45
        );

        gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(
            0.18,
            audioContext.currentTime + 0.03
        );
        gain.gain.exponentialRampToValueAtTime(
            0.0001,
            audioContext.currentTime + 0.5
        );

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.5);

        oscillator.onended = () => audioContext.close();
    }
    function playTerminalSound() {
        const audioContext = new (
            window.AudioContext || window.webkitAudioContext
        )();

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = 'sine';

        oscillator.frequency.setValueAtTime(
            520,
            audioContext.currentTime
        );

        oscillator.frequency.exponentialRampToValueAtTime(
            1040,
            audioContext.currentTime + 0.25
        );

        gain.gain.setValueAtTime(0.0001, audioContext.currentTime);

        gain.gain.exponentialRampToValueAtTime(
            0.15,
            audioContext.currentTime + 0.03
        );

        gain.gain.exponentialRampToValueAtTime(
            0.0001,
            audioContext.currentTime + 0.35
        );

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.35);

        oscillator.onended = () => audioContext.close();
    }

    // ==========================================
    // GAME END AND MODAL
    // ==========================================
    function togglePause() {
        if (!running || ended) return;

        paused = !paused;

        if (paused) {
            setMissionStatus('PAUSED', '#ffcf70');
            $('status').textContent = 'MISSION PAUSED';
            showModal(
                'MISSION PAUSED',
                'Your mission is temporarily suspended. Resume when ready.',
                'RESUME MISSION',
                () => togglePause()
            );
        } else {
            $('overlay').classList.add('hidden');
            $('status').textContent = 'Mission resumed.';
            last = performance.now();
            requestAnimationFrame(loop);
        }
    }

    function finish(win, msg) {
        running = false;
        ended = true;
        setMissionStatus(
            win ? 'COMPLETED' : 'MISSION FAILED',
            win ? '#73e4b4' : '#ff5268'
        );

        $('status').textContent = msg;

        showModal(
            win ? 'MISSION COMPLETE' : 'MISSION FAILED',
            msg + ' Final score: ' + score + '.',
            win ? 'PLAY AGAIN' : 'RETRY LEVEL',
            () => {
                score = 0;
                reset(1);
            }
        );
    }
    // Dynamic Mission Status
    function setMissionStatus(status, color) {
        $('missionStatusText').textContent = status;

        const indicator = document.querySelector('.status-indicator');

        indicator.style.background = color;
        indicator.style.color = color;
        indicator.style.boxShadow = `0 0 10px ${color}`;
    }

    function showModal(title, body, button, action) {
        $('modalTitle').textContent = title;
        $('modalText').textContent = body;
        $('modalButton').textContent = button;
        $('modalButton').onclick = () => action();

        $('overlay').classList.remove('hidden');
    }

    // ==========================================
    // GAME RENDERING
    // ==========================================

    function draw() {
        ctx.clearRect(0, 0, W, H);

        const bg = ctx.createLinearGradient(0, 0, W, H);

        bg.addColorStop(0, '#0b1b24');
        bg.addColorStop(1, '#071018');

        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Tactical grid
        ctx.strokeStyle = 'rgba(100,160,170,.10)';
        ctx.lineWidth = 1;

        for (let x = 0; x < W; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, H);
            ctx.stroke();
        }

        for (let y = 0; y < H; y += 40) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
            ctx.stroke();
        }

        // Background vignette
        const vignette = ctx.createRadialGradient(
            W / 2,
            H / 2,
            120,
            W / 2,
            H / 2,
            560
        );

        vignette.addColorStop(0, 'rgba(0,0,0,0)');
        vignette.addColorStop(1, 'rgba(0,0,0,.42)');

        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, W, H);

        // Guard vision beams
        for (const g of guards) {
            const beamPulse = 0.85 + Math.sin(elapsed * 3 + g.x) * 0.15;
            const beamRange = g.range * beamPulse;
            const playerNear = Math.hypot(
                player.x - g.x,
                player.y - g.y
            ) < g.range;

            const warningPulse = 0.75 + Math.sin(elapsed * 8) * 0.25;
            ctx.save();

            ctx.shadowColor = 'rgba(255,75,99,.5)';
            ctx.shadowBlur = 18;

            ctx.beginPath();
            ctx.moveTo(g.x, g.y);

            ctx.arc(
                g.x,
                g.y,
                beamRange,
                g.angle - CONFIG.guards.visionHalfAngle,
                g.angle + CONFIG.guards.visionHalfAngle
            );

            ctx.closePath();

            const beam = ctx.createRadialGradient(
                g.x,
                g.y,
                8,
                g.x,
                g.y,
                beamRange
            );

           const warningAlpha = playerNear ? warningPulse : 1;

            beam.addColorStop(
                0,
                `rgba(255,82,104,${0.24 * warningAlpha})`
            );

            beam.addColorStop(
                1,
                `rgba(255,82,104,${0.035 * warningAlpha})`
            );

            ctx.fillStyle = beam;
            ctx.fill();

            ctx.shadowBlur = 0;
            ctx.strokeStyle = 'rgba(255,113,128,.35)';
            ctx.lineWidth = 1.2;
            ctx.stroke();

            ctx.restore();
        }

        // Terminals
        terminals.forEach(t => {
            const pulse =
                1 + Math.sin(elapsed * 4 + (t.x * 0.01)) * 0.08;

            ctx.save();
            ctx.translate(t.x, t.y);
            ctx.scale(pulse, pulse);

            ctx.shadowColor = t.done ? '#71ffc0' : '#ffc96b';
            ctx.shadowBlur = t.done ? 20 : 13;

            ctx.strokeStyle = t.done
                ? 'rgba(113,255,192,.75)'
                : 'rgba(255,201,107,.6)';

            ctx.lineWidth = 2;

            ctx.beginPath();
            ctx.arc(
                0,
                0,
                19 + Math.sin(elapsed * 3) * 2,
                0,
                Math.PI * 2
            );

            ctx.stroke();
            // Terminal activation progress ring
            if (t.done) {
                ctx.beginPath();
                ctx.arc(
                    0,
                    0,
                    25,
                    -Math.PI / 2,
                    -Math.PI / 2 + Math.PI * 2 * t.activation
                );

                ctx.strokeStyle = '#8affc6';
                ctx.lineWidth = 3;
                ctx.shadowColor = '#71ffc0';
                ctx.shadowBlur = 12;
                ctx.stroke();
            }

            ctx.shadowBlur = 10;
            ctx.fillStyle = t.done ? '#23614d' : '#775321';
            ctx.fillRect(-12, -15, 24, 30);

            ctx.fillStyle = t.done ? '#a4ffda' : '#ffe2a0';
            ctx.fillRect(-7, -10, 14, 12);

            ctx.fillStyle = '#17252a';
            ctx.fillRect(-5, 7, 10, 3);

            ctx.restore();

            ctx.fillStyle = t.done ? '#8affc6' : '#f5d17c';
            ctx.font = '10px system-ui';
            ctx.textAlign = 'center';

            ctx.fillText(
                t.done ? 'ACCESS GRANTED' : 'SECURE TERMINAL',
                t.x,
                t.y + 31
            );
        });

        // Walls
        walls.forEach(b => {
            const g = ctx.createLinearGradient(
                b.x,
                b.y,
                b.x + b.w,
                b.y + b.h
            );

            g.addColorStop(0, '#71838d');
            g.addColorStop(0.5, '#3d515d');
            g.addColorStop(1, '#263943');

            ctx.fillStyle = g;
            ctx.fillRect(b.x, b.y, b.w, b.h);

            ctx.strokeStyle = '#9aabb1';
            ctx.lineWidth = 1;

            ctx.strokeRect(
                b.x + 0.5,
                b.y + 0.5,
                b.w - 1,
                b.h - 1
            );

            ctx.strokeStyle = 'rgba(220,240,240,.13)';
            ctx.beginPath();
            ctx.moveTo(b.x + 3, b.y + 3);
            ctx.lineTo(b.x + b.w - 3, b.y + 3);
            ctx.stroke();
        });

        // Moving blockers
        blockers.forEach(b => {
            const blockerPulse = 0.7 + Math.sin(elapsed * 4 + b.x) * 0.3;
            ctx.save();

            ctx.shadowColor = '#75eaff';
            ctx.shadowBlur = 10 + blockerPulse * 12;
            ctx.fillStyle = '#91aab3';

            ctx.fillRect(b.x, b.y, b.w, b.h);

            ctx.shadowBlur = 0;
            ctx.strokeStyle = `rgba(160, 240, 255, ${blockerPulse})`;
            ctx.lineWidth = 1.5;

            ctx.strokeRect(
                b.x + 0.5,
                b.y + 0.5,
                b.w - 1,
                b.h - 1
            );

            ctx.restore();
        });

        // Guards
        for (const g of guards) {
            ctx.save();
            ctx.translate(g.x, g.y);
            ctx.rotate(g.angle);

            const step = Math.sin(elapsed * 8 + g.x) * 2.2;

            ctx.shadowColor = '#ff6378';
            ctx.shadowBlur = 13;
            ctx.fillStyle = '#641f30';

            ctx.beginPath();
            ctx.ellipse(0, 3, 8, 12, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.shadowBlur = 0;
            ctx.strokeStyle = '#ff8a98';
            ctx.lineWidth = 3;
            ctx.lineCap = 'round';

            ctx.beginPath();
            ctx.moveTo(-4, 9);
            ctx.lineTo(-5 - step, 16);

            ctx.moveTo(4, 9);
            ctx.lineTo(5 + step, 16);

            ctx.stroke();

            ctx.strokeStyle = '#b94c61';
            ctx.lineWidth = 3;

            ctx.beginPath();
            ctx.moveTo(-6, 0);
            ctx.lineTo(-11, 6);

            ctx.moveTo(6, 0);
            ctx.lineTo(11, 6);

            ctx.stroke();

            ctx.fillStyle = '#ff8a98';

            ctx.beginPath();
            ctx.arc(0, -9, 6, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#fff0ed';
            ctx.fillRect(2, -11, 3, 2);

            ctx.restore();
            // Guard proximity alert indicator
            const playerDistance = Math.hypot(
                player.x - g.x,
                player.y - g.y
            );

            const alertDistance = Math.min(g.range * 0.55, 110);
            
            if (playerDistance < alertDistance) {
                const alertPulse = 0.7 + Math.sin(elapsed * 8) * 0.3;
                
                ctx.save();
                
                ctx.globalAlpha = alertPulse;
                ctx.fillStyle = '#ff5268';
                ctx.shadowColor = '#ff405d';
                ctx.shadowBlur = 12;
                
                ctx.font = 'bold 10px system-ui';
                ctx.textAlign = 'center';
                
                ctx.fillText('! ALERT !', g.x, g.y - 25);
                
                ctx.restore();
            }
        }
    
        // Player ambient glow
        const auraPulse = 0.85 + Math.sin(elapsed * 3) * 0.15;

        ctx.save();

        ctx.globalCompositeOperation = 'lighter';

        const playerAura = ctx.createRadialGradient(
            player.x,
            player.y,
            3,
            player.x,
            player.y,
            42
        );

        playerAura.addColorStop(
            0,
            `rgba(125, 240, 189, ${0.20 * auraPulse})`
        );

        playerAura.addColorStop(
            0.45,
            `rgba(125, 240, 189, ${0.09 * auraPulse})`
        );

        playerAura.addColorStop(
            1,
            'rgba(125, 240, 189, 0)'
        );

        ctx.fillStyle = playerAura;

        ctx.beginPath();
        ctx.arc(player.x, player.y, 42, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Player character
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.rotate(player.facing);

        const stride = player.walking
            ? Math.sin(player.walking) * 3.2
            : 0;
        const bob = player.walking
            ? Math.abs(Math.sin(player.walking * 2)) * 1.2
            : 0;
        ctx.shadowColor = 'rgba(0,0,0,.8)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#090d12';

        ctx.beginPath();
        ctx.ellipse(0, 4 + bob, 9, 13, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;

        // Coat
        ctx.fillStyle = '#151b22';

        ctx.beginPath();
        ctx.moveTo(-7, -2);
        ctx.lineTo(-8, 8);
        ctx.lineTo(-10, 14);
        ctx.lineTo(-4, 16);
        ctx.lineTo(0, 13);
        ctx.lineTo(4, 16);
        ctx.lineTo(10, 14);
        ctx.lineTo(8, 8);
        ctx.lineTo(7, -2);
        ctx.closePath();

        ctx.fill();

        ctx.strokeStyle = '#59616a';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Shirt and tie
        ctx.fillStyle = '#d6d9d8';

        ctx.beginPath();
        ctx.moveTo(-4, -5);
        ctx.lineTo(0, 2);
        ctx.lineTo(4, -5);
        ctx.lineTo(2, 8);
        ctx.lineTo(-2, 8);
        ctx.closePath();

        ctx.fill();

        ctx.fillStyle = '#8d2635';

        ctx.beginPath();
        ctx.moveTo(0, -1);
        ctx.lineTo(2, 3);
        ctx.lineTo(0, 9);
        ctx.lineTo(-2, 3);
        ctx.closePath();

        ctx.fill();

        // Arms
        ctx.strokeStyle = '#69727a';
        ctx.lineWidth = 1.2;

        const armSwing = player.walking
            ? Math.sin(player.walking) * 2.2
            : 0;

        ctx.beginPath();

        ctx.moveTo(-7, 1 + bob);
        ctx.lineTo(-10 - armSwing, 7 + bob);
        ctx.lineTo(-8 - armSwing, 10 + bob);

        ctx.moveTo(7, 1 + bob);
        ctx.lineTo(10 + armSwing, 7 + bob);
        ctx.lineTo(8 + armSwing, 10 + bob);

        ctx.stroke();

        // Shoes
        ctx.strokeStyle = '#10151b';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';

        ctx.beginPath();
        ctx.moveTo(-4, 10);
        ctx.lineTo(-5 - stride, 16);

        ctx.moveTo(4, 10);
        ctx.lineTo(5 + stride, 16);

        ctx.stroke();

        ctx.strokeStyle = '#69727a';
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.moveTo(-5 - stride, 16);
        ctx.lineTo(-2 - stride, 16);

        ctx.moveTo(5 + stride, 16);
        ctx.lineTo(8 + stride, 16);

        ctx.stroke();

        // Head
        ctx.fillStyle = '#b98969';

        ctx.beginPath();
        ctx.arc(0, -8, 5.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#222831';
        ctx.fillRect(-3, -12, 6, 3);

        // Fedora
        ctx.shadowColor = 'rgba(0,0,0,.65)';
        ctx.shadowBlur = 7;
        ctx.fillStyle = '#05070a';

        ctx.beginPath();
        ctx.ellipse(0, -14, 9.5, 3.1, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillRect(-5.8, -20, 11.6, 6);

        ctx.beginPath();
        ctx.ellipse(0, -20, 5.8, 1.9, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#8d2635';
        ctx.fillRect(-5.5, -15.5, 11, 1.4);

        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#626b73';
        ctx.lineWidth = 0.8;

        ctx.beginPath();
        ctx.ellipse(0, -14, 9.5, 3.1, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.restore();
        // Collision feedback
        if (collisionFlash > 0) {
            ctx.save();

            ctx.globalAlpha = collisionFlash / 0.12;
            ctx.strokeStyle = '#ff6478';
            ctx.lineWidth = 2;
            ctx.shadowColor = '#ff405d';
            ctx.shadowBlur = 14;

            ctx.beginPath();
            ctx.arc(
                player.x,
                player.y,
                17 + (1 - collisionFlash / 0.12) * 8,
                0,
                Math.PI * 2
            );

            ctx.stroke();
            ctx.restore();
        }

        // Particles
        particles.forEach(p => {
            ctx.save();

            const lifeRatio = Math.max(0, p.life / p.max);

            ctx.globalAlpha = lifeRatio;
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 12;

            ctx.beginPath();
            ctx.arc(
                p.x,
                p.y,
                p.size * lifeRatio,
                0,
                Math.PI * 2
            );

            ctx.fill();

            ctx.restore();
        });
        // Detection flash
        if (caughtFlash) {
            ctx.fillStyle = 'rgba(255,55,75,.22)';
            ctx.fillRect(0, 0, W, H);
        }

        // Level label
        ctx.fillStyle = '#9bb4bd';
        ctx.font = 'bold 11px system-ui';
        ctx.textAlign = 'left';

        ctx.fillText(
            level === 1
                ? 'TRAINING SIMULATION'
                : level === 2
                    ? 'FACILITY B · SECURITY ACTIVE'
                    : 'FINAL ZONE · MAXIMUM SECURITY',
            14,
            20
        );
    }

    // ==========================================
    // GAME LOOP
    // ==========================================

    function loop(now) {
        if (paused) return;
        if (!running) {
            draw();
            return;
        }

        const dt = Math.min(
            (now - last) / 1000,
            CONFIG.timing.maxFrameDelta
        );

        last = now;

        update(dt);
        draw();

        if (running) {
            requestAnimationFrame(loop);
        }
    }

    // ==========================================
    // KEYBOARD CONTROLS
    // ==========================================

    window.addEventListener('keydown', e => {
        const k = e.key.toLowerCase();

        if (
            ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ']
                .includes(k)
        ) {
            e.preventDefault();
        }

        keys[k] = true;
        if (k === 'p') {
            togglePause();
            return;
        }

        if (k === 'e') {
            interact();
        }

        if (k === 'r') {
            score = 0;
            reset(1);
        }
    });

    window.addEventListener('keyup', e => {
        keys[e.key.toLowerCase()] = false;
    });

    // ==========================================
    // BUTTON EVENTS
    // ==========================================

    $('start').onclick = () => {
        score = 0;
        reset(1);
    };

    $('restart').onclick = () => {
        score = 0;
        reset(1);
    };

    $('modalButton').onclick = () => reset(1);
    
    // Mobile touch controls
    document.querySelectorAll('.mobile-btn').forEach(button => {
        const key = button.dataset.key;
    
        button.addEventListener('pointerdown', e => {
            e.preventDefault();
            keys[key] = true;
    
            if (key === 'e') {
                interact();
                keys[key] = false;
            }
        });
    
        button.addEventListener('pointerup', () => {
            keys[key] = false;
        });
    
        button.addEventListener('pointerleave', () => {
            keys[key] = false;
        });
    
        button.addEventListener('pointercancel', () => {
            keys[key] = false;
        });
    });

    // ==========================================
    // GAME SETTINGS
    // ==========================================

    $('settings').addEventListener('click', () => {
        $('soundToggle').checked = soundEnabled;
        $('difficulty').value = difficulty;
        $('speedControl').value = movementSpeed;
        $('speedValue').textContent = movementSpeed;

        $('settingsOverlay').classList.remove('hidden');
    });

    $('soundToggle').addEventListener('change', e => {
        soundEnabled = e.target.checked;
        localStorage.setItem('shadowAgentSound', soundEnabled);
    });

    $('difficulty').addEventListener('change', e => {
        difficulty = e.target.value;
        localStorage.setItem('shadowAgentDifficulty', difficulty);
    });

    $('speedControl').addEventListener('input', e => {
        movementSpeed = Number(e.target.value);

        $('speedValue').textContent = movementSpeed;

        player.speed = movementSpeed;

        localStorage.setItem('shadowAgentSpeed', movementSpeed);
    });

    $('closeSettings').addEventListener('click', () => {
        $('settingsOverlay').classList.add('hidden');
    });
    // ==========================================
    // INITIAL RENDERING
    // ==========================================

    draw();
})();