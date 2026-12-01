import { NextResponse } from 'next/server';

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY não configurada no servidor.' },
        { status: 500 }
      );
    }

    const { sheetsText, fileName } = await req.json();

    if (!sheetsText) {
      return NextResponse.json(
        { error: 'Conteúdo da planilha vazio.' },
        { status: 400 }
      );
    }

    // Limpa linhas só de vírgulas vazias para reduzir o tamanho enviado
    const cleanedText = String(sheetsText)
      .split('\n')
      .filter((line) => line.replace(/[,;\s]/g, '').length > 0)
      .join('\n')
      .slice(0, 120000);

    const prompt = `
Você é um especialista financeiro em fechamento de eventos.
Analise o conteúdo bruto desta planilha (nome do arquivo: "${fileName}") — mesmo que esteja em uma diagramação diferente, com colunas trocadas, células mescladas ou nomes variados — e extraia TODOS os dados possíveis para o JSON estruturado abaixo.

REGRAS IMPORTANTES:
1. Ignore linhas de "TOTAL", "SUBTOTAL" ou cabeçalhos repetidos para não duplicar valores.
2. Converta todos os valores monetários e quantidades para números puros (ex: 1302.76, sem "R$").
3. Para "date", use o formato YYYY-MM-DD se encontrar alguma data (ou "" se não encontrar).
4. Em "cashiers", se a planilha não tiver o campo "sistema" separado, some debito + credito + pix + dinheiro.
5. Classifique corretamente cada item:
   - "beverages": bebidas, cervejas, baldes, combos, drinks, chopp, água, energético.
   - "foods": porções, fritas, comidas, cozinha.
   - "staff": mão de obra, freelancers, garçons, bar, segurança, limpeza, caixas, portaria, bombeiro, financeiro.
   - "generalCosts": aluguel de espaço, gelo, tráfego pago, designer, máquinas, lanche funcionários, caçamba, estrutura.
   - "attractions": DJs, bandas, artistas, som, iluminação.
   - "promoters": comissões percentuais de promoters (em "percent", ex: 1.0 para 1%, 0.5 para 0,5%).
   - "production": consumo de produção, camarim, artistas, DJ, aniversariantes, divulgadores.
   - "halfPriceConsumption": consumo 50% / meia / desconto funcionário ou sócio.
6. Se alguma seção não existir na planilha, retorne array vazio [] ou 0 nos campos numéricos.

RETORNE APENAS UM JSON VÁLIDO exatamente com esta estrutura:
{
  "name": "string",
  "date": "YYYY-MM-DD ou vazio",
  "venue": "string",
  "publicCount": 0,
  "dreInputs": {
    "centralEventos": 0,
    "taxaSistema": 0,
    "estorno": 0,
    "valorRecebidoAkatu": 0
  },
  "cashiers": [
    { "name": "string", "debito": 0, "credito": 0, "pix": 0, "dinheiro": 0, "sistema": 0 }
  ],
  "beverages": [
    { "name": "string", "qty": 0, "unitPrice": 0 }
  ],
  "foods": [
    { "name": "string", "qty": 0, "unitPrice": 0 }
  ],
  "staff": [
    { "name": "string", "qty": 0, "unitPrice": 0 }
  ],
  "generalCosts": [
    { "name": "string", "qty": 0, "unitPrice": 0 }
  ],
  "attractions": [
    { "name": "string", "qty": 0, "unitPrice": 0 }
  ],
  "promoters": [
    { "name": "string", "percent": 0 }
  ],
  "production": [
    { "beneficiary": "string", "item": "string", "qty": 0, "unitPrice": 0 }
  ],
  "halfPriceConsumption": [
    { "person": "string", "item": "string", "paymentMethod": "Débito", "qty": 0, "unitPrice": 0, "authorizedBy": "Produção" }
  ]
}

CONTEÚDO DA PLANILHA:
${cleanedText}
`;

    const model = 'gemini-3.8-flash';
    let lastError = '';
    let result = null;

    for (let attempt = 1; attempt <= 3; attempt++) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          }),
        }
      );

      if (response.ok) {
        result = await response.json();
        break;
      }

      const errBody = await response.json().catch(() => null);
      lastError = errBody?.error?.message || `HTTP ${response.status}`;
      console.error(`Tentativa ${attempt} falhou (${model}):`, lastError);

      // Se for pico de demanda (503) ou limite temporário (429), aguarda e tenta de novo
      if ((response.status === 503 || response.status === 429) && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
        continue;
      }

      break;
    }

    if (!result) {
      return NextResponse.json(
        {
          error: lastError.includes('high demand')
            ? 'A IA está com alta demanda no momento. Aguarde alguns segundos e tente subir a planilha novamente.'
            : `Erro na IA: ${lastError}`,
        },
        { status: 500 }
      );
    }

    const rawJson = result?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawJson) {
      return NextResponse.json(
        { error: 'A IA não retornou dados válidos.' },
        { status: 500 }
      );
    }

    const cleanJson = rawJson
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsedData = JSON.parse(cleanJson);
    return NextResponse.json({ data: parsedData });
  } catch (error: any) {
    console.error('Erro na rota importar-planilha:', error);
    return NextResponse.json(
      { error: `Erro interno: ${error?.message || 'falha ao processar planilha'}` },
      { status: 500 }
    );
  }
}