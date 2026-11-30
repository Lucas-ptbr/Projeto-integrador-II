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

    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${apiKey}`,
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

        if (!response.ok) {
            return res.status(500).json({ error: data.error?.message || 'Erro na API do Gemini' });
        }

        const textoJson = data.candidates[0].content.parts[0].text;
        const perguntas = JSON.parse(textoJson);

        return res.status(200).json({ perguntas });
    } catch (error) {
        return res.status(500).json({ error: 'Falha ao processar perguntas da IA: ' + error.message });
    }
};
