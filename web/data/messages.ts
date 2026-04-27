// Pre-written campaign messages for the one-click pressure tool.
// Subject + body in EN and FR. {brand} / {executive} / {product} are placeholders
// substituted at compose time.

export type MessageTemplate = {
  id: string;
  audience: "supplement-buyer" | "salmon-shopper" | "investor" | "regulator";
  channel: "email" | "tweet" | "linkedin";
  subject?: { en: string; fr: string };
  body: { en: string; fr: string };
};

export const TEMPLATES: MessageTemplate[] = [
  {
    id: "supplement-email",
    audience: "supplement-buyer",
    channel: "email",
    subject: {
      en: "Drop Antarctic krill oil from your shelves",
      fr: "Retirez le krill antarctique de vos rayons",
    },
    body: {
      en: `Hello {executive},

I'm a customer of {brand} and I'm writing to ask you to stop selling supplements made from Antarctic krill (Euphausia superba).

Antarctic krill is the keystone species of the Southern Ocean — penguins, whales, seals and seabirds depend on it. In 2025 the industrial fleet caught the full 620,000-tonne quota for the first time, and CCAMLR has failed for ten years to extend marine protection where it matters most. Holland & Barrett became the first UK retailer to drop krill oil after a Greenpeace UK campaign. There are equally effective Omega-3 alternatives — wild-caught anchovy oil and algae-based DHA/EPA — already widely available.

Please confirm publicly that {brand} will phase out Antarctic krill products. I will be sharing your response (or its absence) with my network and on social media.

Sincerely,
{name}`,
      fr: `Bonjour {executive},

Je suis client·e de {brand} et je vous écris pour vous demander d'arrêter la vente de compléments à base de krill antarctique (Euphausia superba).

Le krill antarctique est l'espèce clé de l'océan Austral — manchots, baleines, phoques et oiseaux marins en dépendent. En 2025, la flotte industrielle a atteint pour la première fois le quota total de 620 000 tonnes, et la CCAMLR n'a pas réussi depuis dix ans à étendre la protection marine là où elle est la plus nécessaire. Holland & Barrett est devenu le premier distributeur britannique à retirer le krill oil de ses rayons après une campagne Greenpeace UK. Des alternatives Omega-3 tout aussi efficaces — huile d'anchois sauvage et DHA/EPA à base d'algues — sont déjà largement disponibles.

Merci de confirmer publiquement que {brand} mettra fin à la vente de produits au krill antarctique. Je partagerai votre réponse — ou son absence — avec mon entourage et sur les réseaux sociaux.

Cordialement,
{name}`,
    },
  },
  {
    id: "salmon-email",
    audience: "salmon-shopper",
    channel: "email",
    subject: {
      en: "Stop selling salmon fed with Antarctic krill",
      fr: "Cessez la vente de saumon nourri au krill antarctique",
    },
    body: {
      en: `Hello {executive},

I'm a customer at {brand}, and I'm writing because I've learned that the farmed salmon you sell is fed with Antarctic krill meal — sourced from a fishery driving down penguin and whale populations on the Antarctic Peninsula.

Producers like Mowi, SalMar and Cooke Aquaculture have committed publicly NOT to use Antarctic krill in their salmon feed. {brand} could match that commitment with a single sourcing decision.

I am asking {brand} to publicly pledge a krill-free salmon shelf, and to publish a verifiable timeline. I will share your response widely.

Sincerely,
{name}`,
      fr: `Bonjour {executive},

Je suis client·e chez {brand}, et je vous écris parce que j'ai appris que le saumon d'élevage que vous vendez est nourri à la farine de krill antarctique — issue d'une pêcherie qui fait s'effondrer les populations de manchots et de baleines de la péninsule antarctique.

Des producteurs comme Mowi, SalMar ou Cooke Aquaculture se sont publiquement engagés à NE PAS utiliser de krill antarctique dans leur alimentation saumon. {brand} peut faire de même par une simple décision d'approvisionnement.

Je vous demande de prendre publiquement l'engagement d'un rayon saumon sans krill antarctique, avec un calendrier vérifiable. Je partagerai votre réponse largement.

Cordialement,
{name}`,
    },
  },
  {
    id: "tweet-supplement",
    audience: "supplement-buyer",
    channel: "tweet",
    body: {
      en: `Hey @{handle}, your krill oil is mined from the same Antarctic waters where penguin colonies have collapsed by up to 75%. Drop it. Algae and anchovy Omega-3 work just as well. #KrillWars #SaveTheKrill`,
      fr: `Hé @{handle}, votre krill oil est extrait des eaux antarctiques où les colonies de manchots ont chuté jusqu'à -75 %. Retirez-le. Les Omega-3 à base d'algues et d'anchois marchent aussi bien. #KrillWars #SaveTheKrill`,
    },
  },
  {
    id: "tweet-salmon",
    audience: "salmon-shopper",
    channel: "tweet",
    body: {
      en: `@{handle} your farmed salmon is fed Antarctic krill — the keystone species penguins and whales depend on. Mowi and SalMar already source krill-free. Match them. #KrillWars`,
      fr: `@{handle} votre saumon d'élevage est nourri au krill antarctique — l'espèce clé dont dépendent manchots et baleines. Mowi et SalMar s'approvisionnent sans krill. Faites pareil. #KrillWars`,
    },
  },
];
