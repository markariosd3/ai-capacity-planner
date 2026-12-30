import type {Hosting, PlanInputs, WorkType} from '../core/types';

export interface RiskRow {
  readonly topic: string;
  readonly cloud: string;
  readonly selfHosted: string;
}

/** Plain-language security points for a plan, for the page and the summary. */
export interface SecurityNotes {
  readonly headline: string;
  readonly exposure: readonly string[];
  readonly compliance: readonly string[];
  readonly comparison: readonly RiskRow[];
  readonly disclaimer: string;
}

const HEADLINES: Readonly<Record<Hosting, string>> = {
  cloud:
    "With a cloud API, every prompt and answer leave your network for the vendor, so the contract and the vendor's controls carry most of the risk.",
  'self-hosted':
    'Self-hosted, prompts stay on hardware you run, so the risk moves to how well you secure, patch and watch it.',
  both: 'A cloud API sends prompts to a vendor; self-hosting keeps them on hardware you run but makes you responsible for securing it.',
};

const CLOUD_EXPOSURE = [
  'Prompts, files and answers are sent to and processed by the vendor. Check its data retention period and whether it trains on your data.',
  'Check where requests are processed and stored if you have data residency rules.',
  'Route traffic through an AI gateway so you can log, rate-limit and redact what is sent.',
];

const SELF_EXPOSURE = [
  'You patch the model server, drivers and host, and you control who can reach the endpoint.',
  'Model weights, prompt logs and caches are now sensitive data on your systems: encrypt them and limit access.',
  'Downloaded open models are software from a third party: check where they came from before you run them.',
];

const WORK_EXPOSURE: Readonly<Record<WorkType, string>> = {
  'quick-chat':
    'Quick chat still picks up names, customer details and pasted email: set a clear rule on what staff may paste.',
  'long-documents':
    'Long documents often hold contracts, records and personal data: classify them before they are sent to a model.',
  coding:
    'Code prompts can carry secrets, keys and internal hostnames: scan for secrets before code reaches a model.',
};

const COMPLIANCE = [
  'Ask the cloud vendor for its SOC 2 Type II report or ISO 27001 certificate, and its data processing agreement.',
  'Health data in the US needs a HIPAA business associate agreement (BAA) before it goes to a vendor.',
  'Personal data of people in the EU or UK brings GDPR duties: a lawful basis, a processing agreement and rules on transfers.',
  'Keep audit logs of who sent what and when, and add AI systems to your incident response plan.',
  'Check sector rules that apply to you, such as PCI DSS for card data or CJIS for criminal justice data.',
];

const COMPARISON: readonly RiskRow[] = [
  {
    topic: 'Where prompts go',
    cloud: 'To the vendor, under its retention terms',
    selfHosted: 'Stay on hardware you control',
  },
  {
    topic: 'Who patches and hardens',
    cloud: 'The vendor',
    selfHosted: 'Your team',
  },
  {
    topic: 'Audit evidence',
    cloud: "The vendor's SOC 2 or ISO 27001 reports",
    selfHosted: 'Your own controls and logs',
  },
  {
    topic: 'Access control',
    cloud: 'API keys and the vendor console',
    selfHosted: 'Your network, identity provider and firewall',
  },
  {
    topic: 'Outage risk',
    cloud: "The vendor's uptime and rate limits",
    selfHosted: 'Your hardware, spares and on-call',
  },
  {
    topic: 'Cost risk',
    cloud: 'Grows with every token used',
    selfHosted: 'Paid for all month, used or not',
  },
];

const DISCLAIMER =
  'General guidance to start a security review, not legal or compliance advice. Check your own obligations with your security, legal and compliance teams.';

/** Security points that fit the chosen hosting and type of work. */
export function securityNotes(inputs: PlanInputs): SecurityNotes {
  const exposure = [
    ...(inputs.hosting === 'self-hosted' ? [] : CLOUD_EXPOSURE),
    ...(inputs.hosting === 'cloud' ? [] : SELF_EXPOSURE),
    WORK_EXPOSURE[inputs.workType],
  ];
  return {
    headline: HEADLINES[inputs.hosting],
    exposure,
    compliance: COMPLIANCE,
    comparison: COMPARISON,
    disclaimer: DISCLAIMER,
  };
}
