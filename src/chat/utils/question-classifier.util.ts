import { CLASSIFICATION_KEYWORDS } from '../../shared/constants/prompts.constant';

export enum QuestionType {
  WRITE_INTENT = 'write_intent',
  GREETING = 'greeting',
  DEFINITION = 'definition',
  AGGREGATE = 'aggregate',
  SITE_QUERY = 'site_query',
  SPECIFIC_ASSET = 'specific_asset',
  SPECIFIC_PERSON = 'specific_person',
  SPECIFIC_DEPARTMENT = 'specific_department',
  PEOPLE_AGGREGATE = 'people_aggregate',
  DEPARTMENT_AGGREGATE = 'department_aggregate',
  COMPARISON = 'comparison',
  TREND = 'trend',
  UNKNOWN = 'unknown',
}

const GREETING_PATTERNS = [
  /^(hi|hello|hey|howdy|greetings|good\s*(morning|afternoon|evening|day)|what'?s\s*up|sup|hiya|yo|bonjour|hola|ciao)\b/i,
  /^(hi+|hello+|hey+)[\s!?.]*$/i,
  /\b(how are you|how's it going|nice to meet you)\b/i,
];

const PEOPLE_KEYWORDS = [
  'person',
  'people',
  'staff',
  'employee',
  'member',
  'user',
  'technician',
  'engineer',
  'operator',
  'manager',
  'who is',
  'assigned to',
  'maintained by',
  'worked by',
  'responsible for',
  'contact',
  'owner',
  'worker',
];

const DEPARTMENT_KEYWORDS = [
  'department',
  'dept',
  'team',
  'division',
  'group',
  'unit',
  'sector',
  'branch',
];

const GENERIC_QUESTION_PATTERNS = [
  /^what (is|are|does) (a |an |the )?(asset |health |compliance |state |status |score )/i,
  /^(explain|define|describe|tell me about) (what |the )?(asset |health |compliance |state |status )/i,
  /^how (does|do|is|are) (asset |health |compliance |state |status )/i,
  /^(what|how) (is|are) (health score|health status|compliance status|asset state|asset health|asset status)/i,
  /^(can you |please )?(explain|define|describe|tell me) (what |about )?(health|compliance|asset state|asset status)/i,
  /\b(what does|meaning of|definition of)\b/i,
];

const TAG_ID_PATTERN = /\b([A-Z]{2,}-[A-Z0-9-]{3,30})\b/;

const SITE_KEYWORDS = [
  'site',
  'sites',
  'facility',
  'facilities',
  'plant',
  'plants',
  'location',
  'locations',
  'branch',
  'branches',
  'office',
  'building',
  'warehouse',
];

const SITE_QUERY_PATTERNS: RegExp[] = [
  /\b(any|which|what)\s+(site|sites|facility|facilities|plant|plants|location|locations|building|warehouse)\b/i,
  /\b(list|show|display|give|tell me about|where are)\s+(?:me\s+)?(?:all\s+)?(?:my\s+)?(?:the\s+)?(site|sites|facility|facilities|plant|plants|location|locations|building|warehouse)\b/i,
  /\b(site|sites|facility|facilities|plant|plants|location|locations|building|warehouse)\s+(?:available|availble|availabel|avialable|active|accessible|exist|exists|registered)\b/i,
  /\b(available|availble|availabel|avialable|accessible)\s+(site|sites|facility|facilities|plant|plants|location|locations|building|warehouse)\b/i,
  /\b(how many|count of|total number of|number of)\s+(?:our\s+)?(?:the\s+)?(site|sites|facility|facilities|plant|plants|location|locations|building|warehouse)\b/i,
];

const STOP_WORDS = new Set([
  'the',
  'this',
  'that',
  'these',
  'those',
  'a',
  'an',
  'asset',
  'device',
  'equipment',
  'machine',
  'item',
  'unit',
  'it',
  'me',
  'my',
  'our',
  'your',
  'their',
  'its',
  'all',
  'any',
  'some',
  'each',
  'every',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'has',
  'have',
  'had',
  'do',
  'does',
  'did',
  'what',
  'which',
  'who',
  'how',
  'when',
  'where',
  'why',
  'status',
  'health',
  'info',
  'details',
  'state',
  'name',
  'show',
  'tell',
  'give',
  'get',
  'find',
  'check',
  'available',
  'availble',
  'availabel',
  'avialable',
  'please',
  'could',
  'would',
  'should',
  'can',
  'may',
  'about',
  'for',
  'of',
  'in',
  'at',
  'on',
  'with',
]);

export class QuestionClassifier {
  static classify(question: string): QuestionType {
    const lowerQuestion = question.toLowerCase().trim();

    if (this.isGreeting(lowerQuestion)) {
      return QuestionType.GREETING;
    }

    if (this.isSiteQuery(lowerQuestion)) {
      return QuestionType.SITE_QUERY;
    }

    if (
      CLASSIFICATION_KEYWORDS?.WRITE_INTENT &&
      this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.WRITE_INTENT)
    ) {
      return QuestionType.WRITE_INTENT;
    }

    if (TAG_ID_PATTERN.test(question)) {
      return QuestionType.SPECIFIC_ASSET;
    }

    if (this.isGenericDefinitionQuestion(lowerQuestion)) {
      return QuestionType.DEFINITION;
    }

    if (
      CLASSIFICATION_KEYWORDS?.DEFINITION &&
      this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.DEFINITION)
    ) {
      return QuestionType.DEFINITION;
    }

    if (this.isPeopleSpecificQuery(lowerQuestion)) {
      return QuestionType.SPECIFIC_PERSON;
    }

    if (this.isDepartmentSpecificQuery(lowerQuestion)) {
      return QuestionType.SPECIFIC_DEPARTMENT;
    }

    if (this.isPeopleAggregateQuery(lowerQuestion)) {
      return QuestionType.PEOPLE_AGGREGATE;
    }

    if (this.isDepartmentAggregateQuery(lowerQuestion)) {
      return QuestionType.DEPARTMENT_AGGREGATE;
    }

    if (
      CLASSIFICATION_KEYWORDS?.AGGREGATE &&
      this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.AGGREGATE)
    ) {
      return QuestionType.AGGREGATE;
    }

    if (
      CLASSIFICATION_KEYWORDS?.COMPARISON &&
      this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.COMPARISON)
    ) {
      return QuestionType.COMPARISON;
    }

    if (
      CLASSIFICATION_KEYWORDS?.TREND &&
      this.containsKeywords(lowerQuestion, CLASSIFICATION_KEYWORDS.TREND)
    ) {
      return QuestionType.TREND;
    }

    return QuestionType.SPECIFIC_ASSET;
  }

  static isGreeting(input: string): boolean {
    return GREETING_PATTERNS.some((pattern) => pattern.test(input.trim()));
  }

  static isGenericDefinitionQuestion(question: string): boolean {
    return GENERIC_QUESTION_PATTERNS.some((pattern) => pattern.test(question));
  }

  static isPeopleSpecificQuery(question: string): boolean {
    const hasPersonKeyword = PEOPLE_KEYWORDS.some((kw) =>
      question.includes(kw.toLowerCase()),
    );
    return hasPersonKeyword && !this.isAggregateIntent(question);
  }

  static isDepartmentSpecificQuery(question: string): boolean {
    const hasDeptKeyword = DEPARTMENT_KEYWORDS.some((kw) =>
      question.includes(kw.toLowerCase()),
    );
    return hasDeptKeyword && !this.isAggregateIntent(question);
  }

  static isPeopleAggregateQuery(question: string): boolean {
    const hasPersonKeyword = PEOPLE_KEYWORDS.some((kw) =>
      question.includes(kw.toLowerCase()),
    );
    return hasPersonKeyword && this.isAggregateIntent(question);
  }

  static isDepartmentAggregateQuery(question: string): boolean {
    const hasDeptKeyword = DEPARTMENT_KEYWORDS.some((kw) =>
      question.includes(kw.toLowerCase()),
    );
    return hasDeptKeyword && this.isAggregateIntent(question);
  }

  private static isAggregateIntent(question: string): boolean {
    const keywords: string[] = CLASSIFICATION_KEYWORDS.AGGREGATE ?? [];
    return keywords.length > 0 && this.containsKeywords(question, keywords);
  }

  static isSiteQuery(question: string): boolean {
    const hasSiteKeyword = SITE_KEYWORDS.some((kw) => question.includes(kw));
    if (!hasSiteKeyword) return false;
    return SITE_QUERY_PATTERNS.some((p) => p.test(question));
  }

  static extractAssetName(question: string): string | null {
    if (
      this.isGenericDefinitionQuestion(question.toLowerCase()) ||
      this.isSiteQuery(question.toLowerCase())
    ) {
      return null;
    }

    const isValidCandidate = (s: string): boolean => {
      const trimmed = s.trim();
      if (trimmed.length < 2) return false;
      if (STOP_WORDS.has(trimmed.toLowerCase())) return false;
      if (/^[\d\s\W]+$/.test(trimmed)) return false;
      return true;
    };

    const tagMatch = question.match(TAG_ID_PATTERN);
    if (tagMatch?.[1]) return tagMatch[1];

    const doubleQuote = question.match(/"([^"]{2,100})"/);
    if (doubleQuote?.[1] && isValidCandidate(doubleQuote[1]))
      return doubleQuote[1].trim();

    const singleQuote = question.match(/'([^']{2,100})'/);
    if (singleQuote?.[1] && isValidCandidate(singleQuote[1]))
      return singleQuote[1].trim();

    const STOP_BOUNDARY =
      '(?=\\s+(?:is|are|was|has|have|status|health|info|details|\\?)|[?.,]|$)';

    const contextPatterns: RegExp[] = [
      new RegExp(
        `\\bthe\\s+((?:[A-Za-z0-9][A-Za-z0-9#._()/\\s-]{1,60}?))\\s+(?=[a-z]{3,20}\\b)`,
        'i',
      ),
      /\basset\s+(?:named?|called|with\s+name|tagged)\s+([A-Za-z0-9][A-Za-z0-9#._() /\s-]{1,60}?)(?=[?.!,]|$)/i,
      new RegExp(
        `\\b(?:about|for|of|on|details\\s+for|info\\s+on|status\\s+of)\\s+([A-Za-z0-9][A-Za-z0-9#._()\\s/\\-]{1,60}?)${STOP_BOUNDARY}`,
        'i',
      ),
      new RegExp(
        `\\b(?:check|show|find|get|fetch|display|look\\s+up|tell\\s+me\\s+about)\\s+(?:the\\s+)?([A-Za-z0-9][A-Za-z0-9#._()\\s/\\-]{2,60}?)${STOP_BOUNDARY}`,
        'i',
      ),
      /\b([A-Za-z0-9][A-Za-z0-9#._() /\s-]{2,60}?)\s+(?:status|health|info|details|state|condition|report|score|location|owner|user)\b/i,
    ];

    for (const pattern of contextPatterns) {
      const match = question.match(pattern);
      if (match?.[1] && isValidCandidate(match[1])) {
        return match[1].trim();
      }
    }

    const titleCasePhrase = question.match(
      /\b((?:[A-Z][a-zA-Z0-9#._()/]{0,30}(?:\s+|$)){2,6})/,
    );
    if (titleCasePhrase?.[1]) {
      const candidate = titleCasePhrase[1].trim();
      if (isValidCandidate(candidate)) return candidate;
    }

    return null;
  }

  static extractPersonName(question: string): string | null {
    const patterns = [
      /(?:person|employee|staff|user|member)\s+(?:named?\s+)?["']?([A-Z][a-zA-Z\s]{2,30})["']?/i,
      /(?:about|for|show me)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/,
      /"([^"]+)"/,
      /'([^']+)'/,
    ];

    for (const pattern of patterns) {
      const match = question.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return null;
  }

  static extractDepartmentName(question: string): string | null {
    const patterns = [
      /(?:department|dept|team|division)\s+(?:named?\s+)?["']?([a-zA-Z\s&]{3,50})["']?/i,
      /(?:about|for|in)\s+(?:the\s+)?([a-zA-Z\s&]{3,30})\s+(?:department|dept|team)/i,
      /"([^"]+)"/,
      /'([^']+)'/,
    ];

    for (const pattern of patterns) {
      const match = question.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return null;
  }

  private static containsKeywords(text: string, keywords: string[]): boolean {
    return keywords.some((keyword) => text.includes(keyword.toLowerCase()));
  }

  static requiresDatabaseLookup(type: QuestionType): boolean {
    return [
      QuestionType.SPECIFIC_ASSET,
      QuestionType.AGGREGATE,
      QuestionType.COMPARISON,
      QuestionType.TREND,
      QuestionType.SPECIFIC_PERSON,
      QuestionType.SPECIFIC_DEPARTMENT,
      QuestionType.PEOPLE_AGGREGATE,
      QuestionType.DEPARTMENT_AGGREGATE,
    ].includes(type);
  }
}
