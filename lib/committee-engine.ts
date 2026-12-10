import { Type } from '@google/genai';
import { GEMINI_TRADING_MODEL, getGeminiClient } from './gemini';
import { getMarketSnapshotForAsset } from './market-engine';
import { evaluateRiskFirewall } from './risk-firewall';
import {
  AIEmployeeData,
  AssetDefinition,
  CommitteeEvaluationResponse,
  MarketSnapshot,
  PortfolioData,
  RiskPolicyData,
  TradeRecord,
} from './types';

const FALLBACK_TRADING_MODEL = 'gemini-3.5-flash-lite';

async function generateWithModelFallback(
  ai: ReturnType<typeof getGeminiClient>,
  params: {
    contents: string;
    config?: Record<string, unknown>;
  }
) {
  const models = [FALLBACK_TRADING_MODEL, GEMINI_TRADING_MODEL];
  let lastError: unknown = null;
  for (const model of models) {
    try {
      return await ai.models.generateContent({
        model,
        contents: params.contents,
        config: params.config,
      });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

function buildQuantitativeTechnicalFallback(snapshot: MarketSnapshot): {
  verdict: 'BUY' | 'SELL' | 'HOLD';
  confidence: number;
  summary: string;
  keyLevels: string;
} {
  const { ema20, ema50, rsi14, macd, macdSignal, support, resistance, trend } =
    snapshot.indicators;
  const bullish = ema20 > ema50 && macd >= macdSignal && rsi14 >= 48 && rsi14 <= 72;
  const bearish = ema20 < ema50 && macd <= macdSignal && rsi14 <= 52 && rsi14 >= 28;
  const verdict: 'BUY' | 'SELL' | 'HOLD' = bullish
    ? 'BUY'
    : bearish
    ? 'SELL'
    : 'HOLD';
  const confidence = bullish || bearish ? 73 : 56;
  return {
    verdict,
    confidence,
    summary: `تحليل كمي مباشر للبنية السعرية: الاتجاه العام ${trend} مع تقاطع EMA20 (${ema20}) مقابل EMA50 (${ema50}) ومؤشر RSI14 عند ${rsi14} وزخم MACD (${macd}).`,
    keyLevels: `دعم ${support} / مقاومة ${resistance}`,
  };
}

function parseNewsResponse(rawText: string) {
  const verdictMatch = rawText.match(/VERDICT\s*:\s*(BUY|SELL|HOLD)/i);
  const confMatch = rawText.match(/CONFIDENCE\s*:\s*(\d{1,3})/i);
  const sentMatch = rawText.match(/SENTIMENT\s*:\s*(إيجابي|سلبي|محايد)/i);
  const summaryMatch = rawText.match(/SUMMARY\s*:\s*([\s\S]+)/i);

  const verdictRaw = verdictMatch?.[1]?.toUpperCase();
  const verdict: 'BUY' | 'SELL' | 'HOLD' =
    verdictRaw === 'BUY' || verdictRaw === 'SELL' ? verdictRaw : 'HOLD';
  const confidence = Math.max(
    10,
    Math.min(98, Number(confMatch?.[1] ?? 65) || 65)
  );
  const sentiment = (sentMatch?.[1] as 'إيجابي' | 'سلبي' | 'محايد') || 'محايد';
  const summary = (summaryMatch?.[1] || rawText)
    .replace(/```[\s\S]*?```/g, '')
    .trim()
    .slice(0, 750);

  return { verdict, confidence, sentiment, summary };
}

export async function runTradingCommitteeEvaluation(params: {
  asset: AssetDefinition;
  employees: AIEmployeeData[];
  portfolio: Pick<
    PortfolioData,
    'cashBalance' | 'startingCapital' | 'dailyRealizedPnl' | 'emergencyStopActive'
  >;
  riskPolicy: RiskPolicyData;
  openTrades: Array<Pick<TradeRecord, 'symbol' | 'notionalValue'>>;
  strictLiveOnly?: boolean;
}): Promise<CommitteeEvaluationResponse> {
  const {
    asset,
    employees,
    portfolio,
    riskPolicy,
    openTrades,
    strictLiveOnly = true,
  } = params;

  const ai = getGeminiClient();
  const snapshot = await getMarketSnapshotForAsset(asset);

  const techEmp = employees.find((e) => e.role === 'technical');
  const newsEmp = employees.find((e) => e.role === 'news');
  const execEmp = employees.find((e) => e.role === 'executor');

  const recentCandlesText = snapshot.candles
    .slice(-12)
    .map(
      (c) =>
        `${c.time} O:${c.open} H:${c.high} L:${c.low} C:${c.close} V:${c.volume}`
    )
    .join(' | ');

  const techStyleGuide =
    techEmp?.style === 'aggressive'
      ? 'أسلوب هجومي نشط: بادر باقتناص فرص الزخم والاختراقات المبكرة بثقة عالية عند توافق الاتجاه.'
      : techEmp?.style === 'conservative'
      ? 'أسلوب محافظ: ادخل عند تأكيد الاتجاه والمستويات الرئيسية مع إدارة مخاطرة منضبطة.'
      : 'أسلوب متوازن عملي: إذا كان الاتجاه واضحاً (تقاطع EMA20/EMA50 أو زخم سعري وحجم تداول داعم)، أعطِ توصية BUY أو SELL واضحة؛ ولا تختر HOLD إلا في التذبذب العرضي الميت تماماً.';

  const technicalPrompt = `حلل الأصل التالي فنياً بشكل عملي واحترافي باللغة العربية فقط:
الأصل: ${asset.symbol} (${asset.nameAr}) عبر منصة ${asset.exchange}
حالة التغذية: ${snapshot.feedStatus === 'live' ? 'سعر حي موثّق' : 'سوق مغلق / سعر مرجعي'}
السعر الحالي: ${snapshot.price} | التغير 24س: ${snapshot.change24hPct}%
المؤشرات الفنية المحسوبة:
- EMA20: ${snapshot.indicators.ema20}
- EMA50: ${snapshot.indicators.ema50}
- RSI14: ${snapshot.indicators.rsi14}
- MACD: ${snapshot.indicators.macd} (إشارة: ${snapshot.indicators.macdSignal})
- ATR14: ${snapshot.indicators.atr14}
- الدعم: ${snapshot.indicators.support} | المقاومة: ${snapshot.indicators.resistance}
- الاتجاه العام: ${snapshot.indicators.trend}
آخر 12 شمعة: ${recentCandlesText}
أسلوب المحلل: ${techStyleGuide} | الإطار الزمني: ${techEmp?.timeframe || '1h'}
توجيهات المستخدم الخاصة: ${techEmp?.customMandate || 'التقط فرص الاتجاه والزخم بوضوح مع احترام الدعم والمقاومة.'}`;

  const technicalPromise =
    techEmp && (!techEmp.hired || !techEmp.active)
      ? Promise.resolve({
          verdict: 'HOLD' as const,
          confidence: 50,
          summary:
            'المحلل الفني في وضع الإيقاف المؤقت حالياً — لم يشارك في التصويت.',
          keyLevels: `دعم ${snapshot.indicators.support} / مقاومة ${snapshot.indicators.resistance}`,
        })
      : generateWithModelFallback(ai, {
          contents: technicalPrompt,
          config: {
            systemInstruction:
              'أنت «طارق المنصور»، محلل فني وكمي عملي محترف. مهمتك اقتناص فرص التداول الحقيقية وليس الجمود الدائم: عندما يكون الاتجاه صاعداً (EMA20 > EMA50 أو MACD إيجابي أو ارتداد قوي من دعم مع RSI بين 35 و76) أوصِ بـ BUY بثقة واضحة (70-85%)، وعندما يكون هابطاً بوضوح أوصِ بـ SELL. لا تختر HOLD إلا إذا كان السوق عرضياً تماماً بلا اتجاه. قدم توصية ودرجة ثقة وملخصاً عربياً مكثفاً (2-3 جمل) وأهم مستويات الدعم والمقاومة.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                verdict: {
                  type: Type.STRING,
                  enum: ['BUY', 'SELL', 'HOLD'],
                },
                confidence: { type: Type.NUMBER },
                summary: { type: Type.STRING },
                keyLevels: { type: Type.STRING },
              },
              required: ['verdict', 'confidence', 'summary', 'keyLevels'],
            },
          },
        })
          .then((res) => {
            const parsed = JSON.parse((res.text ?? '{}').trim()) as {
              verdict: 'BUY' | 'SELL' | 'HOLD';
              confidence: number;
              summary: string;
              keyLevels: string;
            };
            return {
              verdict: parsed.verdict || 'HOLD',
              confidence: Math.max(
                0,
                Math.min(100, Math.round(parsed.confidence || 50))
              ),
              summary: (parsed.summary || '').slice(0, 750),
              keyLevels: (parsed.keyLevels || '').slice(0, 200),
            };
          })
          .catch(() => buildQuantitativeTechnicalFallback(snapshot));

  const newsPrompt = `ابحث في أحدث الأخبار المالية والاقتصادية وتدفقات السيولة المتعلقة بالأصل ${asset.symbol} (${asset.nameAr}) وسوق ${asset.market} اليوم.
السعر الحالي: ${snapshot.price} | التغير خلال 24 ساعة: ${snapshot.change24hPct}% | حجم التداول 24س: ${snapshot.volume24h}
توجيهات المستخدم لمحللة الأخبار: ${newsEmp?.customMandate || 'رصد الأخبار المؤثرة وتدفقات السيولة والمشاعر السوقية.'}
أسلوب التحليل: ${newsEmp?.style || 'balanced'}.
التزم تماماً بالتنسيق النصي التالي في ردك (بالعربية):
VERDICT: BUY أو SELL أو HOLD
CONFIDENCE: رقم من 0 إلى 100
SENTIMENT: إيجابي أو سلبي أو محايد
SUMMARY: ملخص عربي مكثف في 3 جمل يوضح أهم الأخبار الحية وتدفقات السيولة والمحفزات وتأثيرها المباشر على السعر.`;

  const newsPromise =
    newsEmp && (!newsEmp.hired || !newsEmp.active)
      ? Promise.resolve({
          verdict: 'HOLD' as const,
          confidence: 50,
          sentiment: 'محايد' as const,
          summary:
            'محللة الأخبار والمشاعر في وضع الإيقاف المؤقت حالياً — لم تشارك في التصويت.',
          sources: [] as string[],
        })
      : (async () => {
          try {
            const res = await generateWithModelFallback(ai, {
              contents: newsPrompt,
              config: {
                systemInstruction:
                  'أنتِ «نورة العتيبي»، محللة أخبار كلية ومشاعر أسواق مال. قيّمي الزخم الإخباري وتدفقات السيولة بموضوعية عملية: عندما تكون الأخبار والسيولة داعمة للاتجاه أوصي بـ BUY أو SELL بوضوح، ولا تعرقلي الفرص لمجرد مخاوف عامة معتادة في السوق.',
                tools: [{ googleSearch: {} }],
              },
            });
            const parsed = parseNewsResponse(res.text ?? '');
            const chunks =
              res.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
            const sources: string[] = [];
            for (const ch of chunks) {
              const web = (ch as { web?: { uri?: string; title?: string } }).web;
              if (web?.uri) {
                const entry = web.title
                  ? `${web.title.slice(0, 80)} | ${web.uri}`
                  : web.uri;
                if (!sources.includes(entry) && sources.length < 6) {
                  sources.push(entry.slice(0, 280));
                }
              }
            }
            return { ...parsed, sources };
          } catch {
            // Fallback when googleSearch tool hits rate limit (429): evaluate macro sentiment without grounding tool
            try {
              const fallbackRes = await generateWithModelFallback(ai, {
                contents: newsPrompt,
                config: {
                  systemInstruction:
                    'أنتِ «نورة العتيبي»، محللة أخبار كلية ومشاعر أسواق مال. قيّمي الزخم وتدفقات السيولة والمشاعر بموضوعية عملية بالصيغة المطلوبة بدقة.',
                },
              });
              const parsed = parseNewsResponse(fallbackRes.text ?? '');
              return {
                ...parsed,
                sources: [
                  `تغذية السوق المباشرة (${snapshot.feedSource}) | السعر: ${snapshot.price} (${snapshot.change24hPct >= 0 ? '+' : ''}${snapshot.change24hPct}%)`,
                ],
              };
            } catch {
              const pos = snapshot.change24hPct > 0.6;
              const neg = snapshot.change24hPct < -0.6;
              return {
                verdict: pos ? ('BUY' as const) : neg ? ('SELL' as const) : ('HOLD' as const),
                confidence: pos || neg ? 72 : 55,
                sentiment: pos ? ('إيجابي' as const) : neg ? ('سلبي' as const) : ('محايد' as const),
                summary: `قراءة السيولة الكلية وحركة السعر خلال 24 ساعة (${snapshot.change24hPct}%) على منصة ${asset.exchange} تشير إلى زخم ${pos ? 'إيجابي داعم' : neg ? 'بيعي حذر' : 'متوازن يتطلب التريث'}.`,
                sources: [`تغذية ${snapshot.feedSource} الحية`],
              };
            }
          }
        })();

  const [technical, news] = await Promise.all([technicalPromise, newsPromise]);

  const techWeight = techEmp?.active ? techEmp.voteWeight : 0;
  const newsWeight = newsEmp?.active ? newsEmp.voteWeight : 0;
  const execWeight = execEmp?.active ? execEmp.voteWeight : 35;

  const minNetRR = Math.max(1.2, riskPolicy.minRiskRewardRatio);
  const atrBase = Math.max(snapshot.indicators.atr14, snapshot.price * 0.012);
  const recommendedStopDist = atrBase * 1.4;
  const recommendedTpDist = recommendedStopDist * (minNetRR + 0.55);

  let execParsed: {
    proposedAction: 'BUY' | 'SELL' | 'HOLD';
    consensusScore: number;
    stopLoss: number;
    takeProfit: number;
    summary: string;
    failureScenario: string;
  };

  try {
    const executorRes = await generateWithModelFallback(ai, {
      contents: `أنت الآن في اجتماع لجنة التداول التلقائي لاتخاذ القرار النهائي حول ${asset.symbol} (${asset.nameAr}) على منصة ${asset.exchange}.
السعر المرجعي الوسطي: ${snapshot.price} | حالة التغذية: ${snapshot.feedStatus} | ATR14: ${snapshot.indicators.atr14} | الدعم: ${snapshot.indicators.support} | المقاومة: ${snapshot.indicators.resistance}

1) تقرير طارق المنصور (المحلل الفني — وزن ${techWeight}%):
التوصية: ${technical.verdict} | الثقة: ${technical.confidence}%
التفاصيل: ${technical.summary} | المستويات: ${technical.keyLevels}

2) تقرير نورة العتيبي (محللة الأخبار والمشاعر — وزن ${newsWeight}%):
التوصية: ${news.verdict} | الثقة: ${news.confidence}% | المشاعر: ${news.sentiment}
التفاصيل: ${news.summary}

3) سياسة جدار المخاطر للمستخدم:
- الحد الأدنى لنسبة العائد للمخاطرة الصافية: ${riskPolicy.minRiskRewardRatio}:1
- الحد الأدنى لدرجة إجماع الفريق: ${riskPolicy.minTeamConfidence}%
- أسلوب المنفذ (وزن ${execWeight}%): ${execEmp?.style || 'balanced'}
- توجيهات المستخدم للمنفذ: ${execEmp?.customMandate || 'تنفيذ الفرص المدروسة بحماية وقف خسارة صارم.'}

قواعد اتخاذ القرار العملي (مهم جداً):
- إذا اتفق طارق ونورة على BUY أو SELL: نفّذ الصفقة فوراً (${technical.verdict}) واحسب consensusScore أعلى من متوسط ثقتهما بـ 5 نقاط (مقيد بـ 95).
- إذا أوصى أحدهما بـ BUY أو SELL بثقة >= 65% وكان الآخر HOLD (دون تعارض مباشر): بادر بالتنفيذ في اتجاه الإشارة الواضحة مع احترام وقف الخسارة.
- لا تختر HOLD إلا إذا تعارض طارق ونورة مباشرة (أحدهما BUY والآخر SELL) أو اتفق كلاهما على HOLD.
- اضبط وقف الخسارة (stopLoss) بمسافة قريبة من ${recommendedStopDist.toFixed(asset.decimals)} عن السعر الحالي، وجني الأرباح (takeProfit) بمسافة لا تقل عن ${recommendedTpDist.toFixed(asset.decimals)} بحيث تتجاوز نسبة العائد للمخاطرة الصافية ${riskPolicy.minRiskRewardRatio}:1 بوضوح حتى بعد خصم العمولات.
- اكتب بند «سيناريو الفشل» (failureScenario) في جملة واضحة محددة.
- اكتب ملخصاً تنفيذياً عربياً واضحاً (جملتين).`,
      config: {
        systemInstruction:
          'أنت «فيصل الحربي»، منفذ صفقات محترف وحاسم. وظيفتك تحويل التحليل الجيد إلى صفقات منظمة بوقف خسارة وهدف واضحين بدلاً من التردد الدائم، مع الالتزام الكامل بهندسة وقف الخسارة وجني الأرباح وذكر سيناريو الفشل بوضوح.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            proposedAction: {
              type: Type.STRING,
              enum: ['BUY', 'SELL', 'HOLD'],
            },
            consensusScore: { type: Type.NUMBER },
            stopLoss: { type: Type.NUMBER },
            takeProfit: { type: Type.NUMBER },
            summary: { type: Type.STRING },
            failureScenario: { type: Type.STRING },
          },
          required: [
            'proposedAction',
            'consensusScore',
            'stopLoss',
            'takeProfit',
            'summary',
            'failureScenario',
          ],
        },
      },
    });

    execParsed = JSON.parse((executorRes.text ?? '{}').trim()) as typeof execParsed;
  } catch {
    const agreeBuy =
      (technical.verdict === 'BUY' && news.verdict !== 'SELL') ||
      (news.verdict === 'BUY' && technical.verdict !== 'SELL' && news.confidence >= 68);
    const agreeSell =
      (technical.verdict === 'SELL' && news.verdict !== 'BUY') ||
      (news.verdict === 'SELL' && technical.verdict !== 'BUY' && news.confidence >= 68);
    const action: 'BUY' | 'SELL' | 'HOLD' = agreeBuy
      ? 'BUY'
      : agreeSell
      ? 'SELL'
      : 'HOLD';
    execParsed = {
      proposedAction: action,
      consensusScore: Math.min(
        92,
        Math.round(Math.max(technical.confidence, news.confidence))
      ),
      stopLoss:
        action === 'SELL'
          ? snapshot.price + recommendedStopDist
          : snapshot.price - recommendedStopDist,
      takeProfit:
        action === 'SELL'
          ? snapshot.price - recommendedTpDist
          : snapshot.price + recommendedTpDist,
      summary: `قرار تنفيذي مبني على توافق المؤشرات الفنية (${technical.verdict}) وقراءة السيولة الكلية (${news.verdict}) مع ضبط الوقف والهدف وفق ATR14.`,
      failureScenario:
        'يفشل السيناريو في حال كسر مستوى الدعم/المقاومة المحوري أو حدوث صدمة سيولة مفاجئة عكس الاتجاه.',
    };
  }

  const proposedAction =
    execParsed.proposedAction === 'BUY' || execParsed.proposedAction === 'SELL'
      ? execParsed.proposedAction
      : 'HOLD';
  const consensusScore = Math.max(
    0,
    Math.min(100, Math.round(execParsed.consensusScore || 50))
  );

  // Calibrate SL/TP if executor produced a valid BUY/SELL signal whose TP was slightly too tight to cover round-trip fees
  let calibratedSL = Number(execParsed.stopLoss || 0);
  let calibratedTP = Number(execParsed.takeProfit || 0);
  if (proposedAction === 'BUY') {
    if (!Number.isFinite(calibratedSL) || calibratedSL <= 0 || calibratedSL >= snapshot.price * 0.996) {
      calibratedSL = snapshot.price - recommendedStopDist;
    }
    const slDist = Math.max(snapshot.price - calibratedSL, snapshot.price * 0.008);
    const minTp = snapshot.price + slDist * (minNetRR + 0.45);
    if (!Number.isFinite(calibratedTP) || calibratedTP < minTp) {
      calibratedTP = minTp;
    }
  } else if (proposedAction === 'SELL') {
    if (!Number.isFinite(calibratedSL) || calibratedSL <= snapshot.price * 1.004) {
      calibratedSL = snapshot.price + recommendedStopDist;
    }
    const slDist = Math.max(calibratedSL - snapshot.price, snapshot.price * 0.008);
    const maxTp = snapshot.price - slDist * (minNetRR + 0.45);
    if (!Number.isFinite(calibratedTP) || calibratedTP <= 0 || calibratedTP > maxTp) {
      calibratedTP = Math.max(snapshot.price * 0.5, maxTp);
    }
  }

  const riskFirewall = evaluateRiskFirewall({
    symbol: asset.symbol,
    market: asset.market,
    exchange: asset.exchange,
    decimals: asset.decimals,
    proposedAction,
    consensusScore,
    entryPrice: snapshot.price,
    atr14: snapshot.indicators.atr14,
    feedStatus: snapshot.feedStatus,
    strictLiveOnly,
    stopLoss: calibratedSL,
    takeProfit: calibratedTP,
    portfolio,
    riskPolicy,
    openTrades,
  });

  const failureScenario = (execParsed.failureScenario || '').trim().slice(0, 280);
  const combinedSummary = failureScenario
    ? `${(execParsed.summary || '').trim()} | سيناريو الفشل: ${failureScenario}`.slice(
        0,
        780
      )
    : (execParsed.summary || '').trim().slice(0, 780);

  return {
    symbol: asset.symbol,
    assetName: asset.nameAr,
    market: asset.market,
    exchange: asset.exchange,
    marketSnapshot: snapshot,
    technical,
    news,
    executor: {
      proposedAction,
      consensusScore,
      entryPrice: riskFirewall.effectiveEntryPrice,
      midPrice: snapshot.price,
      stopLoss: riskFirewall.sanitizedStopLoss,
      takeProfit: riskFirewall.sanitizedTakeProfit,
      summary: combinedSummary,
      failureScenario,
    },
    riskFirewall: {
      passed: riskFirewall.passed,
      reason: riskFirewall.reason,
      finalAction: riskFirewall.finalAction,
      quantity: riskFirewall.quantity,
      notionalValue: riskFirewall.notionalValue,
      riskAmount: riskFirewall.riskAmount,
      riskRewardRatio: riskFirewall.riskRewardRatio,
      executionRoute: riskFirewall.executionRoute,
      spreadAndSlippagePct: riskFirewall.spreadAndSlippagePct,
      estimatedRoundTripFee: riskFirewall.estimatedRoundTripFee,
      liveFeedVerified: riskFirewall.liveFeedVerified,
    },
  };
}
