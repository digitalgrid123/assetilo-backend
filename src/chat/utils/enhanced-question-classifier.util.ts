import { QuestionClassifier, QuestionType } from './question-classifier.util';
export { QuestionType };

export enum QuestionPrimitive {
  STATUS = 'STATUS',
  ISSUES = 'ISSUES',
  PREDICTION = 'PREDICTION',
  RECOMMENDATION = 'RECOMMENDATION',
  WHY = 'WHY',
  GREETING = 'GREETING',
  WRITE_INTENT = 'WRITE_INTENT',
}

export interface QuestionIntent {
  primitive: QuestionPrimitive;
  type: QuestionType;
  userPersona?: string;
  confidence: number;
}

export class EnhancedQuestionClassifier {
  private static readonly PRIMITIVE_PATTERNS = {
    STATUS: {
      direct: [
        /what'?s\s+(happening|going on|the status|current|state)/i,
        /show\s+me\s+(status|current|state)/i,
        /give\s+me\s+(status|update|overview)/i,
        /how\s+(is|are)\s+.+\s+(doing|performing)/i,
        /what\s+is\s+the\s+(current\s+)?(state|condition|status)/i,
        /how\s+are\s+we\s+(doing|running)/i,
        /are\s+we\s+(in\s+control|on\s+track)/i,
      ],
      indirect: [
        /tell\s+me\s+about/i,
        /what\s+do\s+you\s+know\s+about/i,
        /information\s+(on|about)/i,
        /details\s+(of|about|for)/i,
        /check\s+(on|the)/i,
        /look\s+at/i,
        /overview/i,
        /summary/i,
        /snapshot/i,
        /dashboard/i,
        /operational\s+health/i,
        /where\s+do\s+things\s+stand/i,
      ],
    },

    ISSUES: {
      direct: [
        /what'?s\s+(wrong|broken|failing|the\s+problem)/i,
        /show\s+me\s+(issues|problems|errors|failures|alerts)/i,
        /any\s+(issues|problems|alerts|failures)/i,
        /what\s+needs\s+(attention|fixing|repair)/i,
        /which\s+.+\s+(failing|broken|critical|overdue)/i,
        /anything\s+(slipping|falling\s+through)/i,
      ],
      indirect: [
        /most\s+(issues|problems|downtime)/i,
        /highest\s+(repair|failure|maintenance)/i,
        /recurring\s+(issues|problems|fault)/i,
        /compliance\s+risk/i,
        /at\s+risk\b/i,
        /fail(ing)?\s+(an\s+)?inspection/i,
        /overdue/i,
        /unresolved/i,
        /ignored/i,
        /open\s+for\s+(too\s+)?long/i,
        /backlog/i,
        /stuck\s+(ticket|work\s*order)/i,
        /losing\s+(money|time|efficiency)/i,
        /costing\s+us/i,
        /inefficien/i,
        /non[- ]?compliant/i,
        /burning\s+money/i,
      ],
    },

    PREDICTION: {
      direct: [
        /what'?s\s+(coming|next|likely|expected)/i,
        /predict/i,
        /forecast/i,
        /will\s+.+\s+(fail|break|need)/i,
        /likely\s+to\s+(fail|break|go\s+down)/i,
        /about\s+to/i,
        /going\s+to\s+(fail|break)/i,
      ],
      indirect: [
        /soon/i,
        /upcoming/i,
        /future/i,
        /next\s+(week|month|quarter|year)/i,
        /outlook/i,
        /preventive|preventative/i,
        /before\s+it/i,
        /potential/i,
        /wear\s+out/i,
        /end\s+of\s+life/i,
        /risks?\s+(are\s+)?(increasing|growing|rising)/i,
        /around\s+the\s+corner/i,
      ],
    },

    RECOMMENDATION: {
      direct: [
        /what\s+should\s+I\s+(do|prioriti[sz]e|fix)/i,
        /what\s+should\s+we\s+(do|fix|tackle)/i,
        /recommend/i,
        /suggest/i,
        /advise/i,
        /best\s+(practice|approach|action)/i,
        /how\s+(can|should)\s+(I|we)\s+(improve|fix|optimize)/i,
        /where\s+can\s+we\s+(cut|save|reduce)/i,
      ],
      indirect: [
        /prioriti[sz]e/i,
        /focus\s+on/i,
        /fix\s+first/i,
        /tackle\s+first/i,
        /action\s+plan/i,
        /strategy/i,
        /where\s+to\s+start/i,
        /what\s+next/i,
        /reduce\s+cost/i,
        /improve\s+(efficiency|margin|performance)/i,
        /optimize/i,
        /worth\s+(fixing|replacing)/i,
        /repair\s+(or|vs\.?)\s+replace/i,
        /first\s+across\s+the\s+business/i,
      ],
    },

    WHY: {
      direct: [
        /why\s+(is|are|do|does|did)/i,
        /what'?s\s+the\s+reason/i,
        /what\s+caused/i,
        /root\s+cause/i,
        /explain\s+why/i,
      ],
      indirect: [
        /how\s+come/i,
        /what\s+led\s+to/i,
        /behind\s+this/i,
        /reason\s+(for|behind)/i,
        /cause\s+of/i,
        /due\s+to/i,
        /because\s+of/i,
        /trend/i,
        /pattern/i,
        /history/i,
        /recurring/i,
      ],
    },
  };

  /** Most specific personas first — first match wins. */
  private static readonly PERSONA_DETECTION_ORDER: ReadonlyArray<
    readonly [string, RegExp[]]
  > = [
    [
      'ENGINEER_TECHNICIAN',
      [
        /jobs?\s+(assigned\s+to\s+me|for\s+me)\b/i,
        /assigned\s+to\s+me\b/i,
        /my\s+(tasks?|jobs?|work\s*orders?|tickets?|assignments?)\b/i,
        /what\s+am\s+i\s+(doing|working\s+on)\b/i,
        /history\s+of\s+(this|the)\s+asset/i,
        /fix\s+for\s+this/i,
        /which\s+parts?\b/i,
        /priority\s+order/i,
        /spare\s+parts?\b/i,
        /field\s+(work|service)\b/i,
      ],
    ],
    [
      'SITE_MANAGER',
      [
        /\bmy\s+site\b/i,
        /\bat\s+my\s+site\b/i,
        /\bour\s+(site|facility|location|building)\b/i,
        /care\s+home/i,
        /how\s+does\s+my\s+site\s+compare/i,
        /staff\s+tasks/i,
        /\btasks?\s+(incomplete|outstanding|open)\b/i,
        /inspection[- ]ready/i,
        /attention\s+today/i,
        /prioriti[sz]e\s+today/i,
        /risks?\s+in\s+my\s+building/i,
      ],
    ],
    [
      'FINANCE_MANAGER',
      [
        /\bcost(s)?\b/i,
        /\bbudget\b/i,
        /\broi\b/i,
        /\bspend(ing)?\b/i,
        /financial/i,
        /commercial/i,
        /\bmargins?\b/i,
        /over\s+budget/i,
        /\bmoney\b/i,
        /waste|wastage/i,
        /savings?\b/i,
        /highest\s+.*\s+cost/i,
        /cost\s+trend/i,
      ],
    ],
    [
      'COMPLIANCE_MANAGER',
      [
        /compliance/i,
        /regulatory/i,
        /\baudit\b/i,
        /audit\s+readiness/i,
        /non[- ]?compliant/i,
        /penalt(y|ies)/i,
        /\bstandards?\b/i,
        /fail(ing)?\s+(an\s+)?inspection/i,
        /quality\s+(assurance|system)/i,
        /iso\s*\d+/i,
      ],
    ],
    [
      'ASSET_DIRECTOR',
      [
        /lifecycle/i,
        /portfolio/i,
        /\bcapex\b/i,
        /\bestates\b/i,
        /degrad/i,
        /12[- ]?month/i,
        /repair\s+(or|vs\.?)\s+replace/i,
        /replace\s+(or|vs\.?)\s+maintain/i,
        /asset\s+health\s+score/i,
        /where\s+should\s+we\s+invest/i,
      ],
    ],
    [
      'EXECUTIVE_LEADERSHIP',
      [
        /\bceo\b|\bcoo\b|\bcfo\b|board|leadership|executive\b/i,
        /strategic/i,
        /high[- ]?level/i,
        /biggest\s+operational\s+risk/i,
        /across\s+the\s+business/i,
        /business[- ]wide/i,
        /trends?\s+i\s+should\s+care/i,
        /summary\s+of\s+operational/i,
        /underperforming\s+sites?/i,
        /losing\s+efficien|\befficien/i,
        /\bmargins?\b/i,
      ],
    ],
    [
      'OPERATIONS_MANAGER',
      [
        /across\s+(all\s+)?(sites|locations)/i,
        /which\s+sites/i,
        /multi[- ]?site/i,
        /regional/i,
        /compare\s+.*\s+sites/i,
        /performance\s+across/i,
        /all\s+locations/i,
        /pattern(s)?\s+(across|between)/i,
      ],
    ],
    [
      'MAINTENANCE_MANAGER',
      [
        /maintenance/i,
        /facilit(y|ies)/i,
        /preventive|preventative/i,
        /breakdown/i,
        /workload/i,
        /overdue\s+maintenance/i,
        /\bmttr\b|mean\s+time\s+to\s+repair/i,
        /time\s+to\s+fix/i,
        /repair\s+frequency/i,
        /urgent\s+maintenance/i,
        /which\s+.*\s+need(s)?\s+(fixing|service)/i,
      ],
    ],
  ];

  static classifyWithIntent(question: string): QuestionIntent {
    const lowerQ = question.toLowerCase();

    if (this.isGreeting(lowerQ)) {
      return {
        primitive: QuestionPrimitive.GREETING,
        type: QuestionType.GREETING,
        confidence: 1.0,
      };
    }

    if (this.hasWriteIntent(lowerQ)) {
      return {
        primitive: QuestionPrimitive.WRITE_INTENT,
        type: QuestionType.WRITE_INTENT,
        confidence: 1.0,
      };
    }

    const primitive = this.detectPrimitive(question);
    const persona = this.detectPersona(question);
    const type = this.inferQuestionType(question);

    return {
      primitive,
      type,
      userPersona: persona,
      confidence: this.calculateConfidence(question, primitive),
    };
  }

  private static detectPrimitive(question: string): QuestionPrimitive {
    const scores = new Map<QuestionPrimitive, number>();

    for (const [primitive, patterns] of Object.entries(
      this.PRIMITIVE_PATTERNS,
    )) {
      let score = 0;

      for (const pattern of patterns.direct) {
        if (pattern.test(question)) {
          score += 3;
        }
      }

      for (const pattern of patterns.indirect) {
        if (pattern.test(question)) {
          score += 1;
        }
      }

      scores.set(primitive as QuestionPrimitive, score);
    }

    let maxScore = 0;
    let detectedPrimitive = QuestionPrimitive.STATUS;

    for (const [primitive, score] of scores.entries()) {
      if (score > maxScore) {
        maxScore = score;
        detectedPrimitive = primitive;
      }
    }

    return detectedPrimitive;
  }

  private static detectPersona(question: string): string | undefined {
    for (const [persona, patterns] of this.PERSONA_DETECTION_ORDER) {
      for (const pattern of patterns) {
        if (pattern.test(question)) {
          return persona;
        }
      }
    }
    return undefined;
  }

  private static inferQuestionType(question: string): QuestionType {
    if (QuestionClassifier.isSiteQuery(question.toLowerCase())) {
      return QuestionType.SITE_QUERY;
    }

    if (
      /\b(staff|people|employee|engineer|technician|member|team)\b/i.test(
        question,
      )
    ) {
      if (
        /\b(all|list|show|how\s+many|which|who|overloaded|busiest|compare)\b/i.test(
          question,
        )
      ) {
        return QuestionType.PEOPLE_AGGREGATE;
      }
      return QuestionType.SPECIFIC_PERSON;
    }

    if (/\b(department|dept)\b/i.test(question)) {
      if (/\b(all|list|show|compare)\b/i.test(question)) {
        return QuestionType.DEPARTMENT_AGGREGATE;
      }
      return QuestionType.SPECIFIC_DEPARTMENT;
    }

    if (
      /\b(what\s+is|what\s+does|define|explain|meaning)\b/i.test(question) &&
      !/\b(asset|site|person|department)\b/i.test(question)
    ) {
      return QuestionType.DEFINITION;
    }

    if (
      /\b(all\s+assets|list|how\s+many|total|count|summary|overview)\b/i.test(
        question,
      ) ||
      /\b(top\s+\d+|most\s+|highest\s+|biggest\s+|worst\s+|best\s+|ranked)\b/i.test(
        question,
      ) ||
      /\b(operational\s+health|executive\s+summary)\b/i.test(question) ||
      /\b(biggest|major|key)\s+(risk|risk\s+factors?)\b/i.test(question) ||
      /\b(biggest|largest)\s+operational\s+risk/i.test(question)
    ) {
      return QuestionType.AGGREGATE;
    }

    if (
      /\b(compare|versus|vs\.?|difference\s+between|stack\s+up|measure\s+up|relative\s+to|compared\s+to)\b/i.test(
        question,
      )
    ) {
      return QuestionType.COMPARISON;
    }

    if (
      /\b(trend|over\s+time|historical|history|past|frequency)\b/i.test(
        question,
      ) ||
      /\b(cost\s+)?trend/i.test(question) ||
      /\b(this|last)\s+week\b.*\b(vs|versus|compared)\b/i.test(question) ||
      /\bmonth\s+over\s+month\b/i.test(question)
    ) {
      return QuestionType.TREND;
    }

    const assetName = this.extractAssetName(question);
    if (assetName) {
      return QuestionType.SPECIFIC_ASSET;
    }

    return QuestionType.UNKNOWN;
  }

  private static calculateConfidence(
    question: string,
    primitive: QuestionPrimitive,
  ): number {
    const patterns = (
      this.PRIMITIVE_PATTERNS as Record<
        string,
        { direct: RegExp[]; indirect: RegExp[] }
      >
    )[primitive];

    if (!patterns) return 0.5;

    for (const pattern of patterns.direct) {
      if (pattern.test(question)) {
        return 0.9;
      }
    }

    for (const pattern of patterns.indirect) {
      if (pattern.test(question)) {
        return 0.7;
      }
    }

    return 0.5;
  }

  static extractAssetName(question: string): string | null {
    const aboutMatch = question.match(
      /\babout\s+(?:the\s+)?([a-zA-Z0-9\s\-_]+?)(?:\s+asset)?(?:\?|$|\.|\s+at\s+|\s+in\s+)/i,
    );
    if (aboutMatch?.[1]) {
      const name = aboutMatch[1].trim();
      if (name.length > 2 && !/^(this|that|an|my|our|the)$/i.test(name)) {
        return name;
      }
    }

    const tagMatch = question.match(
      /\b(asset\s+)?tag\s*[:#]?\s*([a-zA-Z0-9\-_]+)/i,
    );
    if (tagMatch?.[2]) {
      return tagMatch[2];
    }

    const theMatch = question.match(
      /\bthe\s+([a-zA-Z0-9\s\-_]{3,30})(?:\s+asset)?(?:\?|$|\.|\s+is\s+|\s+has\s+)/i,
    );
    if (theMatch?.[1]) {
      const name = theMatch[1].trim();
      if (
        !/^(first|last|latest|newest|oldest|current|previous|next)$/i.test(name)
      ) {
        return name;
      }
    }

    return null;
  }

  private static isGreeting(question: string): boolean {
    const greetings = [
      /^(hi|hello|hey|greetings|good\s+(morning|afternoon|evening))[\s!.?]*$/i,
      /^(what'?s\s+up|how'?s\s+it\s+going|howdy)[\s!.?]*$/i,
    ];
    return greetings.some((pattern) => pattern.test(question));
  }

  private static hasWriteIntent(question: string): boolean {
    const writePatterns = [
      /\b(update|change|modify|delete|create|mark|set)\s+(the|my|this)/i,
      /\bcan\s+you\s+(update|change|modify|delete|mark|set)/i,
      /\bplease\s+(update|change|modify|delete|mark|set)/i,
    ];
    return writePatterns.some((pattern) => pattern.test(question));
  }

  static classify(question: string): QuestionType {
    const intent = this.classifyWithIntent(question);
    return intent.type;
  }

  static extractPersonName(question: string): string | null {
    const patterns = [
      /\b(?:about|for|person|staff|employee|engineer|technician)\s+([A-Z][a-zA-Z\s'-]+?)(?:\?|$|\.|\s+at\s+)/,
      /\b([A-Z][a-zA-Z\s'-]+?)\s+(?:is|has|was|works)/,
    ];

    for (const pattern of patterns) {
      const match = question.match(pattern);
      if (match?.[1]) {
        return match[1].trim();
      }
    }

    return null;
  }

  static extractDepartmentName(question: string): string | null {
    const patterns = [
      /\b(?:department|dept)\s+(?:of\s+)?([a-zA-Z\s&-]+?)(?:\?|$|\.|\s+at\s+)/i,
      /\b([a-zA-Z\s&-]+?)\s+(?:department|dept)\b/i,
    ];

    for (const pattern of patterns) {
      const match = question.match(pattern);
      if (match?.[1]) {
        return match[1].trim();
      }
    }

    return null;
  }
}
