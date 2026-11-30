module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Método não permitido' });
    }

    const { tema = 'Técnicas de Estudo', dificuldade = 'Médio' } = req.body || {};
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        return res.status(500).json({ error: 'Chave GEMINI_API_KEY não configurada na Vercel.' });
    }

    const xpPorNivel = {
        'Fácil': 20,
        'Médio': 35,
        'Difícil': 50
    };
    const xpQuestao = xpPorNivel[dificuldade] || 30;

    const prompt = `
    Você é um gerador de quizzes educacionais para o sistema de estudos "Sistema Alpha".
    Crie exatamente 5 perguntas inéditas de múltipla escolha sobre o tema "${tema}" com nível de dificuldade "${dificuldade}".
    Retorne APENAS um array JSON válido (sem markdown, sem crases, sem texto extra) neste formato exato:
    [
      {
        "question": "Pergunta clara e objetiva?",
        "options": ["Alternativa A", "Alternativa B", "Alternativa C", "Alternativa D"],
        "answer": 0,
        "xp": ${xpQuestao}
      }
    ]
    Regras obrigatórias:
    - "answer" deve ser o número do índice da resposta correta (0, 1, 2 ou 3).
    - "xp" deve ser exatamente ${xpQuestao} em todas as questões.
    - Todas as perguntas e opções devem estar em português do Brasil.
    `;

    async function chamarModelo(nomeModelo) {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/${nomeModelo}:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: { responseMimeType: "application/json" }
                })
            }
        );
        const data = await response.json();
        return { ok: response.ok, status: response.status, data };
    }

    try {
        // 1. Tenta o modelo principal recomendado (gemini-3.8-flash)
        let resultado = await chamarModelo('models/gemini-3.8-flash');

        // 2. Se estiver congestionado (503/429), aguarda 2s e tenta novamente
        if (!resultado.ok && (resultado.status === 503 || resultado.status === 429)) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            resultado = await chamarModelo('models/gemini-3.8-flash');
        }

        // 3. Se ainda falhar, busca automaticamente outro modelo Flash/Pro ativo na sua conta
        if (!resultado.ok) {
            const listaRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
            const listaData = await listaRes.json();

            const modelosDisponiveis = (listaData.models || [])
                .filter(m =>
                    m.supportedGenerationMethods?.includes('generateContent') &&
                    m.name !== 'models/gemini-3.8-flash' &&
                    (m.name.includes('flash') || m.name.includes('pro'))
                )
                .map(m => m.name);

            for (const modeloAlternativo of modelosDisponiveis) {
                resultado = await chamarModelo(modeloAlternativo);
                if (resultado.ok) break;
            }
        }

        if (!resultado.ok || !resultado.data.candidates?.[0]?.content?.parts?.[0]?.text) {
            const msgErro = resultado.data?.error?.message || 'Os servidores da IA estão temporariamente ocupados. Tente novamente em instantes.';
            return res.status(503).json({ error: msgErro });
        }

        const textoJson = resultado.data.candidates[0].content.parts[0].text;
        const perguntas = JSON.parse(textoJson);

        return res.status(200).json({ perguntas });
    } catch (error) {
        return res.status(500).json({ error: 'Falha ao processar perguntas da IA: ' + error.message });
    }
};
