const SUPABASE_URL = 'https://jhfimjnshedtusmckyyr.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Capr8UU6DwPd7MvOKKQfeQ_kk-7W7fX';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const XP_PER_LEVEL = 1000;
let dificuldadeSelecionada = 'Médio';
let questions = [];
let currentQuestionIndex = 0;
let correctAnswers = 0;
let xpGanhoNaSessao = 0;
let bloqueadoParaClique = false;

lucide.createIcons();

// Verifica se o usuário está logado
window.onload = function () {
    const session = sessionStorage.getItem('active_session');
    if (!session) {
        window.location.href = 'login.html';
    }
};

window.selecionarTema = (tema) => {
    document.getElementById('tema-input').value = tema;
};

window.selecionarDificuldade = (nivel, botao) => {
    dificuldadeSelecionada = nivel;
    document.querySelectorAll('.dif-btn').forEach(btn => {
        btn.className = 'dif-btn p-4 rounded-xl bg-[#070B19] border border-slate-700 text-center transition';
    });
    botao.className = 'dif-btn p-4 rounded-xl bg-indigo-600/20 border-2 border-indigo-500 text-center transition';
};

window.iniciarQuizComIA = async () => {
    const tema = document.getElementById('tema-input').value.trim() || 'Técnicas de Estudo';
    const errorEl = document.getElementById('setup-error');

    errorEl.classList.add('hidden');
    document.getElementById('setup-screen').classList.add('hidden');
    document.getElementById('loading-screen').classList.remove('hidden');

    try {
        const response = await fetch('/api/gerar-quiz', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                tema: tema,
                dificuldade: dificuldadeSelecionada
            })
        });

        const data = await response.json();

        if (!response.ok || !data.perguntas || data.perguntas.length === 0) {
            throw new Error(data.error || 'Não foi possível gerar as perguntas.');
        }

        questions = data.perguntas;
        currentQuestionIndex = 0;
        correctAnswers = 0;
        xpGanhoNaSessao = 0;

        document.getElementById('loading-screen').classList.add('hidden');
        document.getElementById('quiz-screen').classList.remove('hidden');
        renderQuestion();
    } catch (err) {
        document.getElementById('loading-screen').classList.add('hidden');
        document.getElementById('setup-screen').classList.remove('hidden');
        errorEl.innerText = 'Erro ao gerar quiz com IA: ' + err.message;
        errorEl.classList.remove('hidden');
    }
};

function renderQuestion() {
    bloqueadoParaClique = false;
    const q = questions[currentQuestionIndex];
    const letras = ['A', 'B', 'C', 'D'];

    document.getElementById('question-counter').innerText = `Pergunta ${currentQuestionIndex + 1} de ${questions.length}`;
    document.getElementById('score-counter').innerText = `${correctAnswers} acertos`;
    document.getElementById('xp-session-badge').innerText = `+${xpGanhoNaSessao} XP`;
    document.getElementById('progress-bar').style.width = `${((currentQuestionIndex + 1) / questions.length) * 100}%`;
    document.getElementById('question-text').innerText = q.question;

    const container = document.getElementById('options-container');
    container.innerHTML = '';

    q.options.forEach((optionText, index) => {
        const btn = document.createElement('button');
        btn.className = 'w-full text-left p-4 rounded-xl bg-[#070B19] border border-slate-800 hover:border-indigo-500 flex items-center gap-4 transition';
        btn.innerHTML = `
            <span class="w-8 h-8 rounded-full border border-slate-700 flex items-center justify-center text-xs font-bold text-slate-400 shrink-0">${letras[index]}</span>
            <span class="font-medium text-slate-200">${optionText}</span>
        `;
        btn.onclick = () => selecionarResposta(index, btn);
        container.appendChild(btn);
    });
}

async function selecionarResposta(indiceEscolhido, botaoClicado) {
    if (bloqueadoParaClique) return;
    bloqueadoParaClique = true;

    const q = questions[currentQuestionIndex];
    const botoes = document.getElementById('options-container').children;

    if (indiceEscolhido === q.answer) {
        correctAnswers++;
        xpGanhoNaSessao += Number(q.xp || 30);
        botaoClicado.classList.remove('border-slate-800');
        botaoClicado.classList.add('border-emerald-500', 'bg-emerald-500/10');
    } else {
        botaoClicado.classList.remove('border-slate-800');
        botaoClicado.classList.add('border-rose-500', 'bg-rose-500/10');
        // Mostra qual era a alternativa certa
        if (botoes[q.answer]) {
            botoes[q.answer].classList.remove('border-slate-800');
            botoes[q.answer].classList.add('border-emerald-500', 'bg-emerald-500/10');
        }
    }

    document.getElementById('score-counter').innerText = `${correctAnswers} acertos`;
    document.getElementById('xp-session-badge').innerText = `+${xpGanhoNaSessao} XP`;

    setTimeout(() => {
        currentQuestionIndex++;
        if (currentQuestionIndex < questions.length) {
            renderQuestion();
        } else {
            finalizarQuizESalvarXP();
        }
    }, 900);
}

async function finalizarQuizESalvarXP() {
    document.getElementById('quiz-screen').classList.add('hidden');
    document.getElementById('result-screen').classList.remove('hidden');

    const email = sessionStorage.getItem('active_session');
    let xpFinal = xpGanhoNaSessao;
    let textoBonus = '';

    if (email) {
        const { data: user } = await db
            .from('usuarios')
            .select('*')
            .eq('email', email)
            .single();

        if (user) {
            const hoje = new Date().toISOString().split('T')[0];
            const ontem = new Date(Date.now() - 86400000).toISOString().split('T')[0];

            let novaOfensiva = user.streak || 0;
            if (user.last_date === ontem) {
                novaOfensiva += 1;
            } else if (user.last_date !== hoje) {
                novaOfensiva = 1;
            }

            // Dobra o XP se o usuário tiver mais de 1 dia de ofensiva
            if (novaOfensiva > 1 && xpFinal > 0) {
                xpFinal = xpFinal * 2;
                textoBonus = `🔥 Bônus de Ofensiva (${novaOfensiva} dias): XP dobrado!`;
            } else {
                textoBonus = `Ofensiva atual: ${novaOfensiva} dia(s)`;
            }

            const novoXpTotal = (user.xp || 0) + xpFinal;
            const novoNivel = Math.floor(novoXpTotal / XP_PER_LEVEL) + 1;

            await db
                .from('usuarios')
                .update({
                    xp: novoXpTotal,
                    level: novoNivel,
                    streak: novaOfensiva,
                    last_date: hoje
                })
                .eq('email', email);
        }
    }

    document.getElementById('result-summary').innerText = `Você acertou ${correctAnswers} de ${questions.length} perguntas (${dificuldadeSelecionada}).`;
    document.getElementById('result-xp').innerText = `+${xpFinal} XP`;
    document.getElementById('result-bonus').innerText = textoBonus;
    lucide.createIcons();
}

window.reiniciarSetup = () => {
    document.getElementById('result-screen').classList.add('hidden');
    document.getElementById('setup-screen').classList.remove('hidden');
};
