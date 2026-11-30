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

    // Lista de modelos: tenta o principal e, se estiver congestionado, passa para o alternativo
    const modelos = ['gemini-3.8-flash', 'gemini-3.8-flash-lite'];
    let ultimoErro = 'Serviço temporariamente ocupado.';

    for (const modelo of modelos) {
        for (let tentativa = 1; tentativa <= 2; tentativa++) {
            try {
                const response = await fetch(
                    `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${apiKey}`,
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

                if (response.ok && data.candidates?.[0]?.content?.parts?.[0]?.text) {
                    const textoJson = data.candidates[0].content.parts[0].text;
                    const perguntas = JSON.parse(textoJson);
                    return res.status(200).json({ perguntas });
                }

                ultimoErro = data.error?.message || 'Erro na API do Gemini';

                // Se não for erro de sobrecarga (503/429), não precisa repetir
                if (response.status !== 503 && response.status !== 429) {
                    break;
                }

                // Aguarda 1,5 segundo antes da nova tentativa
                await new Promise(resolve => setTimeout(resolve, 1500));
            } catch (error) {
                ultimoErro = error.message;
            }
        }
    }

    return res.status(503).json({ error: ultimoErro });
};
