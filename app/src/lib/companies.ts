import type { Company, FieldId, InterviewRound, Job, Length, Persona, RoleGuide, Round } from "./types";

// Company guides: one entry per exact role, with that role's hiring process.
// All companies and people are fictional.

const oa = (label: string, minutes: number, detail: string, id = "oa"): Round => ({ id, label, type: "assessment", minutes, detail });
const r = (
  id: string,
  label: string,
  type: Round["type"],
  minutes: number,
  withWho: string,
  detail: string,
  extra: Partial<Round> = {},
): Round => ({ id, label, type, minutes, with: withWho, detail, ...extra });

export const COMPANIES: Company[] = [
  {
    slug: "northwind",
    name: "Northwind Payments",
    location: "Zurich",
    industry: "Fintech",
    about: "Card and account payments for small businesses across Europe.",
    values: ["Ownership", "Clear writing", "Customer trust"],
    roles: [
      {
        id: "backend-intern",
        title: "Software Engineer Intern, Backend",
        team: "Payments platform",
        level: "intern",
        field: "swe",
        summary: "Six-month internship in the team that builds the APIs moving money for small businesses.",
        duties: ["Build and test REST APIs in Java or Kotlin", "Improve reliability of the refund and payout services", "Write unit and integration tests and review code with the team"],
        requirements: ["Studying computer science or a related field", "Experience with at least one backend language (Java, Kotlin, Python, Go)", "Knowledge of SQL and relational databases", "Familiarity with Git, Docker and testing"],
        rounds: [
          oa("Online coding test", 70, "Two problems on a coding platform, done at home before any interviews."),
          r("recruiter", "Recruiter call", "screen", 20, "A technical recruiter", "Background, motivation and logistics."),
          r("technical", "Technical interview", "technical", 45, "A backend engineer", "CV project deep-dive and one coding problem.", { interviewer: "p-northwind-lena", focus: ["problem_solving", "project_depth"] }),
          r("design", "System design", "design", 45, "A senior backend engineer", "Design a small payments service, with a focus on reliability.", { interviewer: "p-northwind-lena", focus: ["system_design"] }),
          r("manager", "Hiring manager", "behavioural", 30, "The engineering manager", "Ownership, teamwork and your questions.", { interviewer: "p-northwind-jordan" }),
        ],
        topics: [
          { name: "APIs & data modelling", share: 0.3 },
          { name: "Behavioural", share: 0.25 },
          { name: "Testing", share: 0.15 },
          { name: "Concurrency", share: 0.15 },
          { name: "SQL", share: 0.15 },
        ],
        reports: 14,
        updated: "2026-11",
      },
      {
        id: "apm",
        title: "Associate Product Manager",
        team: "Merchant onboarding",
        level: "new_grad",
        field: "product",
        summary: "Graduate role owning parts of the sign-up flow for new merchants, with a team of six engineers.",
        duties: ["Talk to merchants and turn what you learn into clear problems", "Define success metrics and run experiments with the team", "Write specs and prioritise the backlog with engineering"],
        requirements: ["Master's degree in engineering, business or a related field", "Some product, start-up or internship experience", "Comfortable with data: SQL or spreadsheets", "Clear communication in English; German is a plus"],
        rounds: [
          r("recruiter", "Recruiter call", "screen", 25, "A recruiter", "Motivation, background and why product management."),
          r("product", "Product sense", "case", 45, "A senior product manager", "Improve a part of the merchant sign-up flow.", { focus: ["product_sense"] }),
          r("execution", "Metrics & execution", "technical", 45, "A product manager", "A key metric dropped: investigate it, then decide what to ship.", { focus: ["metrics", "prioritisation"] }),
          r("manager", "Hiring manager", "behavioural", 30, "The engineering manager", "Working with engineers, ownership and your questions.", { interviewer: "p-northwind-jordan" }),
        ],
        topics: [
          { name: "Product sense", share: 0.35 },
          { name: "Metrics", share: 0.25 },
          { name: "Prioritisation", share: 0.2 },
          { name: "Behavioural", share: 0.2 },
        ],
        reports: 6,
        updated: "2026-10",
      },
    ],
  },
  {
    slug: "meridian",
    name: "Meridian Partners",
    location: "Geneva",
    industry: "Strategy consulting",
    about: "Strategy and operations work for industrial and healthcare clients.",
    values: ["Structured thinking", "Client focus", "Drive"],
    roles: [
      {
        id: "ba-graduate",
        title: "Business Analyst, Graduate Programme",
        team: "Healthcare practice",
        level: "new_grad",
        field: "consulting",
        summary: "Two-year graduate programme working in small teams on strategy and operations projects.",
        duties: ["Structure business problems and analyse data", "Build models in Excel and present insights to clients", "Work with senior consultants and client teams"],
        requirements: ["Master's degree in engineering, business, economics or sciences", "Strong analytical and problem-solving skills", "Excellent English; French is a plus"],
        rounds: [
          oa("Online test", 60, "Numerical and logical reasoning, plus a short case game."),
          r("first", "First round", "case", 60, "A consultant or engagement manager", "Two interviewer-led cases, each with a short fit question.", { interviewer: "p-meridian-sofia" }),
          r("final", "Final round", "final", 90, "A partner", "A partner case and a longer personal-impact discussion.", { focus: ["synthesis", "fit"] }),
        ],
        topics: [
          { name: "Profitability cases", share: 0.35 },
          { name: "Market sizing", share: 0.2 },
          { name: "Market entry", share: 0.2 },
          { name: "Fit & leadership", share: 0.25 },
        ],
        reports: 9,
        updated: "2026-10",
      },
    ],
  },
  {
    slug: "quanta",
    name: "Quanta Analytics",
    location: "Basel",
    industry: "Health data",
    about: "Analytics and machine learning for hospital operations.",
    values: ["Rigour", "Patient impact", "Curiosity"],
    roles: [
      {
        id: "junior-ds",
        title: "Junior Data Scientist",
        team: "Hospital operations",
        level: "new_grad",
        field: "data",
        summary: "Build forecasting and ML models that help hospitals plan staff and beds.",
        duties: ["Build forecasting and classification models in Python", "Write SQL to prepare data from hospital systems", "Design A/B tests and evaluate impact with clinical teams"],
        requirements: ["MSc in data science, statistics, computer science or similar", "Python, pandas, scikit-learn and SQL", "Statistics and experiment design", "Explaining results to non-technical colleagues"],
        rounds: [
          r("recruiter", "Recruiter call", "screen", 20, "A recruiter", "Background and motivation."),
          oa("Online SQL test", 40, "Five SQL questions on a hospital dataset."),
          r("sql-stats", "SQL & statistics", "technical", 45, "A data scientist", "Live SQL and an A/B testing question.", { interviewer: "p-quanta-daniel", focus: ["sql_data", "statistics"] }),
          r("ml-case", "ML case", "design", 45, "The lead data scientist", "Design a model for a hospital use case.", { interviewer: "p-quanta-daniel", focus: ["modelling"] }),
          r("team", "Team fit", "behavioural", 30, "The team lead", "Working with clinicians and messy data."),
        ],
        topics: [
          { name: "SQL", share: 0.25 },
          { name: "Statistics", share: 0.25 },
          { name: "ML design", share: 0.3 },
          { name: "Behavioural", share: 0.2 },
        ],
        reports: 7,
        updated: "2026-11",
      },
    ],
  },
  {
    slug: "lakeview",
    name: "Lakeview Robotics",
    location: "Lausanne",
    industry: "Robotics",
    about: "Autonomous mobile robots for warehouses.",
    values: ["Hands-on", "Safety", "Team spirit"],
    roles: [
      {
        id: "embedded",
        title: "Embedded Software Engineer",
        team: "Robot control",
        level: "junior",
        field: "hardware",
        summary: "Write and test the firmware that controls motors and safety systems on warehouse robots.",
        duties: ["Develop motor-control and safety firmware in C++", "Debug on real hardware with the test team", "Improve test coverage for embedded code"],
        requirements: ["MSc in electrical engineering, robotics or computer science", "Embedded C or C++", "Basics of control systems and sensors", "Hands-on projects with real hardware"],
        rounds: [
          r("phone", "Phone screen", "screen", 30, "The hiring manager", "Your projects and some basics."),
          r("technical", "Technical", "technical", 60, "An embedded engineer", "Embedded C++, control and debugging.", { interviewer: "p-lakeview-marc", focus: ["fundamentals", "debugging"] }),
          r("deep-dive", "Project deep-dive", "deep_dive", 45, "Two engineers from the team", "Present a past project for 15 minutes, then questions.", { interviewer: "p-lakeview-marc", focus: ["design"] }),
        ],
        topics: [
          { name: "Embedded & C++", share: 0.35 },
          { name: "Control & sensors", share: 0.25 },
          { name: "Debugging", share: 0.2 },
          { name: "Behavioural", share: 0.2 },
        ],
        reports: 5,
        updated: "2026-09",
      },
      {
        id: "navigation-intern",
        title: "Robotics Software Intern, Navigation",
        team: "Navigation",
        level: "intern",
        field: "swe",
        summary: "Six-month internship working on path planning for fleets of warehouse robots.",
        duties: ["Prototype path-planning improvements in C++ or Python", "Run simulations and measure the results", "Present your work to the navigation team"],
        requirements: ["Studying computer science, robotics or a related field", "C++ or Python", "Algorithms and data structures", "Interest in robotics; ROS is a plus"],
        rounds: [
          oa("Coding challenge", 90, "A take-home exercise on path planning in C++ or Python.", "takehome"),
          r("technical", "Technical interview", "technical", 45, "A robotics engineer", "Algorithms on grids and graphs, plus questions on your projects.", { focus: ["problem_solving"] }),
          r("team", "Team interview", "behavioural", 30, "The navigation team lead", "Teamwork, motivation and your questions."),
        ],
        topics: [
          { name: "Graphs & search", share: 0.35 },
          { name: "C++", share: 0.25 },
          { name: "Your projects", share: 0.2 },
          { name: "Behavioural", share: 0.2 },
        ],
        reports: 4,
        updated: "2026-10",
      },
    ],
  },
  {
    slug: "leman",
    name: "Léman Capital",
    location: "Geneva",
    industry: "Investment banking",
    about: "Mid-market M&A advisory.",
    values: ["Precision", "Commitment", "Client service"],
    roles: [
      {
        id: "ma-analyst",
        title: "Analyst, M&A (Industrials)",
        team: "Industrials",
        level: "new_grad",
        field: "finance",
        summary: "Analyst on sell-side mandates for family-owned industrial companies.",
        duties: ["Build valuation models and prepare client materials", "Support due diligence and buyer outreach", "Research industries and comparable deals"],
        requirements: ["Master's degree in finance, economics or a related field", "Accounting and valuation basics", "An internship in banking, audit or consulting is a plus", "Fluent English and French; German is a plus"],
        rounds: [
          oa("Online test", 45, "Numerical and verbal reasoning."),
          r("first", "First round", "technical", 45, "An associate", "Motivation and accounting technicals.", { interviewer: "p-leman-claire", focus: ["accounting", "motivation"] }),
          r("superday", "Superday", "final", 120, "A VP, a director and a managing director", "Three back-to-back interviews: technicals, a deal discussion and fit.", { focus: ["valuation", "markets"] }),
        ],
        topics: [
          { name: "Accounting", share: 0.3 },
          { name: "Valuation", share: 0.3 },
          { name: "Deals & markets", share: 0.2 },
          { name: "Motivation", share: 0.2 },
        ],
        reports: 6,
        updated: "2026-10",
      },
    ],
  },
  {
    slug: "alder",
    name: "Alder Street Trading",
    location: "Zug",
    industry: "Proprietary trading",
    about: "Market-making in European equity and fixed-income derivatives. About 120 people.",
    values: ["Clear thinking", "Teamwork", "Humility"],
    roles: [
      {
        id: "qt-intern",
        title: "Quantitative Trader Intern",
        team: "Equity derivatives",
        level: "intern",
        field: "quant",
        summary: "Ten-week summer internship: a trading course first, then a project with one of the desks.",
        duties: ["Learn options theory and market-making in a structured course", "Build a small pricing or risk tool with a desk", "Trade in simulated markets with the other interns"],
        requirements: ["Studying maths, physics, computer science, engineering or similar", "Strong probability and mental arithmetic", "Enjoys games and making decisions with incomplete information", "No finance knowledge needed"],
        rounds: [
          oa("Online maths test", 30, "Timed mental arithmetic and a short probability quiz."),
          r("phone", "Phone interview", "technical", 45, "A trader", "Probability, expected value and estimation, talked through out loud.", { interviewer: "p-alder-tobias", focus: ["probability", "quant"] }),
          r("final", "Final round", "final", 180, "Traders and a quantitative researcher", "A market-making game, more probability, and a conversation about how you make decisions.", { interviewer: "p-alder-tobias", focus: ["decisions"] }),
        ],
        topics: [
          { name: "Probability", share: 0.35 },
          { name: "Market-making", share: 0.25 },
          { name: "Mental maths", share: 0.2 },
          { name: "Motivation", share: 0.2 },
        ],
        reports: 11,
        updated: "2026-11",
      },
      {
        id: "swe-intern",
        title: "Software Engineer Intern, Low-latency Systems",
        team: "Trading systems",
        level: "intern",
        field: "swe",
        summary: "Summer internship on the parts of the trading system where microseconds matter.",
        duties: ["Write and optimise C++ in the order path", "Measure latency and find bottlenecks", "Build tools together with traders"],
        requirements: ["Studying computer science or a related field", "Good C++ or another systems language", "Algorithms, data structures and how computers work", "Curiosity about performance"],
        rounds: [
          oa("Online coding test", 90, "Three algorithm problems on a coding platform."),
          r("technical", "Technical interview", "technical", 60, "A software engineer", "A coding problem, then questions on memory, caching and concurrency.", { focus: ["problem_solving"] }),
          r("systems", "Systems interview", "design", 60, "A senior engineer", "Design one component of an order-handling system and make it fast.", { focus: ["system_design"] }),
          r("team", "Team fit", "behavioural", 30, "An engineering lead", "Motivation, teamwork and your questions."),
        ],
        topics: [
          { name: "Algorithms", share: 0.3 },
          { name: "C++ & performance", share: 0.3 },
          { name: "Systems", share: 0.2 },
          { name: "Behavioural", share: 0.2 },
        ],
        reports: 8,
        updated: "2026-11",
      },
    ],
  },
  {
    slug: "cirrus",
    name: "Cirrus Systems",
    location: "Zurich",
    industry: "Cloud infrastructure",
    about: "Managed Kubernetes and databases, hosted in European data centres.",
    values: ["Reliability", "Blameless learning", "Customer empathy"],
    roles: [
      {
        id: "sre-graduate",
        title: "Graduate Site Reliability Engineer",
        team: "Platform reliability",
        level: "new_grad",
        field: "swe",
        summary: "Graduate role keeping managed databases and clusters fast and available, joining on-call after six months.",
        duties: ["Automate operations work in Go and Python", "Improve monitoring, alerting and runbooks", "Take part in incident reviews"],
        requirements: ["Degree in computer science or similar", "Linux, networking basics and one programming language", "Interest in distributed systems", "Calm under pressure"],
        rounds: [
          oa("Online coding test", 60, "Two problems on a coding platform."),
          r("recruiter", "Recruiter call", "screen", 20, "A recruiter", "Background, motivation and what on-call looks like."),
          r("coding", "Coding interview", "technical", 45, "A software engineer", "One practical coding problem, such as parsing logs.", { focus: ["problem_solving", "testing"] }),
          r("troubleshooting", "Systems & troubleshooting", "design", 60, "A staff SRE", "Debug a slow service together, then talk about monitoring and on-call.", { interviewer: "p-cirrus-priya", focus: ["system_design"] }),
          r("behavioural", "Behavioural", "behavioural", 30, "An engineering manager", "Incidents, mistakes and teamwork."),
        ],
        topics: [
          { name: "Linux & networking", share: 0.25 },
          { name: "Debugging", share: 0.25 },
          { name: "Coding", share: 0.2 },
          { name: "Monitoring", share: 0.15 },
          { name: "Behavioural", share: 0.15 },
        ],
        reports: 10,
        updated: "2026-11",
      },
    ],
  },
  {
    slug: "orbis",
    name: "Orbis Bio",
    location: "Basel",
    industry: "Biotech",
    about: "Protein design with machine learning, for new medicines. Spun out of a university lab in 2021.",
    values: ["Scientific rigour", "Openness", "Patients first"],
    roles: [
      {
        id: "comp-bio",
        title: "Research Scientist, Computational Biology",
        team: "Protein design",
        level: "junior",
        field: "research",
        summary: "Postdoc-level role developing models for protein design together with the wet-lab team.",
        duties: ["Develop and test ML models for protein design", "Plan experiments with the wet-lab team", "Present results internally and at conferences"],
        requirements: ["PhD in computational biology, machine learning, physics or a related field", "Python and a deep-learning framework", "Publications or projects in protein modelling are a plus"],
        rounds: [
          r("recruiter", "Recruiter call", "screen", 30, "A recruiter", "Background, motivation and timeline."),
          r("talk", "Research talk", "deep_dive", 60, "The research team", "Present your PhD work for 30 minutes, then questions.", { interviewer: "p-orbis-anna", focus: ["research_depth"] }),
          r("technical", "Technical panel", "technical", 60, "Two scientists", "Methods, statistics and how you'd approach one of our problems.", { interviewer: "p-orbis-anna", focus: ["methods", "vision"] }),
          r("head", "Head of research", "behavioural", 30, "The head of research", "Working style, collaboration and motivation."),
        ],
        topics: [
          { name: "Your research", share: 0.35 },
          { name: "ML methods", share: 0.25 },
          { name: "Biology basics", share: 0.2 },
          { name: "Collaboration", share: 0.2 },
        ],
        reports: 3,
        updated: "2026-08",
      },
    ],
  },
  {
    slug: "tessel",
    name: "Tessel Labs",
    location: "Lausanne",
    industry: "AI start-up",
    about: "Document-understanding models for insurers and banks. About 30 people.",
    values: ["Speed", "Ownership", "Honesty"],
    roles: [
      {
        id: "mle-intern",
        title: "Machine Learning Engineer Intern",
        team: "Applied ML",
        level: "intern",
        field: "data",
        summary: "Six-month internship shipping improvements to the models that read insurance documents.",
        duties: ["Train and evaluate document models in PyTorch", "Build data pipelines and evaluation sets", "Ship model improvements to production with the team"],
        requirements: ["Studying computer science, data science or similar", "Python and PyTorch", "ML basics: evaluation, overfitting, baselines", "A project you can talk about in depth"],
        rounds: [
          r("founder", "Founder call", "screen", 30, "A co-founder", "Your background and why a small start-up."),
          oa("Take-home exercise", 240, "A small modelling task on a public dataset, done in your own time.", "takehome"),
          r("deep-dive", "ML deep-dive", "deep_dive", 60, "Two ML engineers", "Go deep on one ML project: data, baselines, evaluation and what you'd change.", { interviewer: "p-tessel-samuel", focus: ["modelling", "project_depth"] }),
          r("coding", "Coding interview", "technical", 45, "An engineer", "A practical Python problem on processing data.", { focus: ["sql_data"] }),
        ],
        topics: [
          { name: "ML evaluation", share: 0.3 },
          { name: "Python", share: 0.25 },
          { name: "Your projects", share: 0.25 },
          { name: "Start-up fit", share: 0.2 },
        ],
        reports: 5,
        updated: "2026-11",
      },
    ],
  },
  {
    slug: "fjord",
    name: "Fjord Mobility",
    location: "Bern",
    industry: "Mobility",
    about: "Journey planning and ticketing app for regional public transport.",
    values: ["Simplicity", "Accessibility", "Reliability"],
    roles: [
      {
        id: "pm-intern",
        title: "Product Manager Intern, Ticketing",
        team: "Ticketing",
        level: "intern",
        field: "product",
        summary: "Six-month internship in the ticketing team of an app used by a million travellers.",
        duties: ["Run user interviews and usability tests", "Analyse funnel data and propose improvements", "Write specs with designers and engineers"],
        requirements: ["Studying engineering, business, design or similar", "Curious about users and data", "SQL or analytics tools are a plus", "German or French, and English"],
        rounds: [
          r("recruiter", "Recruiter call", "screen", 20, "A recruiter", "Motivation and availability."),
          r("product", "Product sense", "case", 45, "A senior product manager", "Improve the app for occasional travellers.", { interviewer: "p-fjord-hannah", focus: ["product_sense"] }),
          r("analytics", "Analytics case", "technical", 45, "A product analyst", "Ticket purchases dropped on one line: find out why.", { focus: ["metrics"] }),
          r("manager", "Hiring manager", "behavioural", 30, "The head of product", "Teamwork, ownership and your questions."),
        ],
        topics: [
          { name: "Product sense", share: 0.35 },
          { name: "Metrics", share: 0.3 },
          { name: "Prioritisation", share: 0.15 },
          { name: "Behavioural", share: 0.2 },
        ],
        reports: 4,
        updated: "2026-10",
      },
    ],
  },
  {
    slug: "kessler",
    name: "Kessler & Roth",
    location: "Zurich",
    industry: "Operations consulting",
    about: "Operations and supply-chain consulting for manufacturers in German-speaking Europe.",
    values: ["Pragmatism", "Client results", "Team spirit"],
    roles: [
      {
        id: "consultant-intern",
        title: "Consultant Intern, Operations",
        team: "Operations practice",
        level: "intern",
        field: "consulting",
        summary: "Three-month internship on a live client project in operations or supply chain.",
        duties: ["Analyse production and supply-chain data", "Prepare client workshops and presentations", "Work on site with client teams"],
        requirements: ["Studying engineering, business or economics", "Strong analytical skills and Excel", "German and English"],
        rounds: [
          oa("Online test", 45, "Numerical reasoning and a short written case."),
          r("case", "Case interview", "case", 45, "A consultant", "One interviewer-led operations case with a short fit part.", { interviewer: "p-kessler-felix" }),
          r("partner", "Partner interview", "final", 45, "A partner", "A shorter case and a conversation about why consulting.", { focus: ["synthesis", "fit"] }),
        ],
        topics: [
          { name: "Operations cases", share: 0.4 },
          { name: "Fit", share: 0.25 },
          { name: "Maths", share: 0.2 },
          { name: "Market sizing", share: 0.15 },
        ],
        reports: 7,
        updated: "2026-11",
      },
    ],
  },
  {
    slug: "lumen",
    name: "Lumen Health",
    location: "Zurich",
    industry: "Digital health",
    about: "An app that helps patients manage chronic conditions together with their care team.",
    values: ["Patient safety", "Kindness", "Craft"],
    roles: [
      {
        id: "frontend-junior",
        title: "Junior Frontend Engineer",
        team: "Patient app",
        level: "junior",
        field: "swe",
        summary: "Build accessible React screens used by patients and nurses every day.",
        duties: ["Build features in React and TypeScript", "Work closely with designers on accessibility", "Write tests and review code"],
        requirements: ["One or two years of frontend experience, or strong projects", "React and TypeScript", "Care for accessibility and testing"],
        rounds: [
          r("recruiter", "Recruiter call", "screen", 20, "A recruiter", "Background, motivation and logistics."),
          oa("Take-home exercise", 180, "Build a small React screen from a design.", "takehome"),
          r("pairing", "Pairing session", "technical", 60, "Two frontend engineers", "Extend your take-home together and talk about testing and accessibility.", { focus: ["testing", "project_depth"] }),
          r("values", "Values interview", "behavioural", 30, "A designer and an engineer", "Collaboration, feedback and why health."),
        ],
        topics: [
          { name: "React & TypeScript", share: 0.3 },
          { name: "Behavioural", share: 0.3 },
          { name: "Accessibility", share: 0.2 },
          { name: "Testing", share: 0.2 },
        ],
        reports: 5,
        updated: "2026-10",
      },
    ],
  },
  {
    slug: "marmot",
    name: "Marmot Games",
    location: "Geneva",
    industry: "Games",
    about: "Independent studio making cosy strategy games for PC and consoles.",
    values: ["Players first", "Playfulness", "Craft"],
    roles: [
      {
        id: "gameplay-intern",
        title: "Gameplay Programmer Intern",
        team: "Gameplay",
        level: "intern",
        field: "swe",
        summary: "Six-month internship building gameplay features for an upcoming strategy game.",
        duties: ["Prototype and build gameplay features in C#", "Fix bugs and improve performance", "Playtest with designers and iterate"],
        requirements: ["Studying computer science or game development", "C# or C++", "A game or project you built", "Maths for games: vectors and basic physics"],
        rounds: [
          oa("Coding test", 60, "C# or C++ questions on a testing platform."),
          r("technical", "Technical interview", "technical", 45, "A senior gameplay programmer", "Vectors, game loops and a small coding problem.", { focus: ["problem_solving"] }),
          r("portfolio", "Portfolio review", "deep_dive", 45, "The lead programmer", "Walk through a game or project you built.", { focus: ["project_depth"] }),
        ],
        topics: [
          { name: "C# & C++", share: 0.3 },
          { name: "Your projects", share: 0.3 },
          { name: "Game maths", share: 0.25 },
          { name: "Teamwork", share: 0.15 },
        ],
        reports: 3,
        updated: "2026-09",
      },
    ],
  },
  {
    slug: "rheinport",
    name: "Rheinport Logistics",
    location: "Basel",
    industry: "Logistics",
    about: "Inland shipping and warehousing along the Rhine.",
    values: ["Reliability", "Pragmatism", "Safety"],
    roles: [
      {
        id: "data-analyst",
        title: "Data Analyst, Network Planning",
        team: "Network planning",
        level: "junior",
        field: "data",
        summary: "Turn shipment and warehouse data into decisions about routes and capacity.",
        duties: ["Build dashboards and analyses in SQL and Python", "Investigate delays and capacity problems with operations", "Present findings to planners and managers"],
        requirements: ["Degree in a quantitative field", "SQL and one analytics tool (Python, R or Power BI)", "Clear communication with non-technical colleagues", "German is a plus"],
        rounds: [
          r("recruiter", "Recruiter call", "screen", 20, "A recruiter", "Background and motivation."),
          oa("SQL exercise", 45, "Online SQL questions on shipment data."),
          r("case", "Analytics case", "technical", 45, "A senior analyst", "Find out why deliveries on one route are late, and what to do about it.", { focus: ["sql_data", "statistics"] }),
          r("manager", "Hiring manager", "behavioural", 30, "The operations manager", "Working with operations teams, and ownership."),
        ],
        topics: [
          { name: "SQL", share: 0.3 },
          { name: "Analytics cases", share: 0.3 },
          { name: "Stakeholders", share: 0.25 },
          { name: "Statistics", share: 0.15 },
        ],
        reports: 4,
        updated: "2026-10",
      },
    ],
  },
  {
    slug: "juramicro",
    name: "Juramicro",
    location: "Neuchâtel",
    industry: "Semiconductors",
    about: "Low-power sensor chips for watches and medical devices.",
    values: ["Precision", "Patience", "Long-term thinking"],
    roles: [
      {
        id: "analog-ic",
        title: "Analog IC Design Engineer",
        team: "Sensor front-ends",
        level: "junior",
        field: "hardware",
        summary: "Design and verify low-noise analog front-ends for sensor chips.",
        duties: ["Design analog blocks such as amplifiers and references", "Simulate and verify designs across corners", "Support lab measurements of new chips"],
        requirements: ["MSc in electrical engineering or microelectronics", "Analog circuit basics: op-amps, noise, matching", "Experience with Cadence or similar tools", "A circuit you designed and can explain"],
        rounds: [
          r("phone", "Phone screen", "screen", 30, "The team lead", "Background and a few basic questions."),
          r("technical", "Technical interview", "technical", 60, "Two analog designers", "Op-amps, noise and a small circuit on the whiteboard.", { focus: ["fundamentals"] }),
          r("project", "Project review", "deep_dive", 45, "A principal engineer", "Walk through a circuit you designed and how you verified it.", { focus: ["design"] }),
          r("team", "Team fit", "behavioural", 30, "The design manager", "Teamwork and motivation."),
        ],
        topics: [
          { name: "Analog fundamentals", share: 0.35 },
          { name: "Your designs", share: 0.25 },
          { name: "Noise & matching", share: 0.2 },
          { name: "Team fit", share: 0.2 },
        ],
        reports: 3,
        updated: "2026-09",
      },
    ],
  },
  {
    slug: "sentier",
    name: "Sentier Energy",
    location: "Fribourg",
    industry: "Energy",
    about: "Grid-scale batteries and the software that runs them.",
    values: ["Safety", "Ownership", "Curiosity"],
    roles: [
      {
        id: "power-electronics",
        title: "Power Electronics Engineer",
        team: "Battery systems",
        level: "junior",
        field: "hardware",
        summary: "Design the converters that connect large battery systems to the grid.",
        duties: ["Design and simulate DC-DC and inverter stages", "Build and test prototypes in the lab", "Work with firmware engineers on control"],
        requirements: ["MSc in electrical engineering", "Power electronics and control basics", "Lab experience with high-voltage equipment is a plus"],
        rounds: [
          r("phone", "Phone screen", "screen", 30, "A recruiter", "Background and motivation."),
          r("technical", "Technical interview", "technical", 60, "A power electronics engineer", "Converter topologies, losses and a short calculation.", { focus: ["fundamentals"] }),
          r("lab", "Lab project discussion", "deep_dive", 45, "Two engineers", "Discuss a hardware project you built and tested.", { focus: ["debugging"] }),
          r("manager", "Hiring manager", "behavioural", 30, "The engineering manager", "Safety mindset, teamwork and your questions."),
        ],
        topics: [
          { name: "Power electronics", share: 0.35 },
          { name: "Lab work", share: 0.25 },
          { name: "Control", share: 0.2 },
          { name: "Team fit", share: 0.2 },
        ],
        reports: 2,
        updated: "2026-08",
      },
    ],
  },
];

// ---------- Typical processes, for jobs without a guide ----------

const TYPICAL: Record<FieldId, Round[]> = {
  swe: [
    oa("Online coding test", 75, "Two or three timed coding problems on a testing platform."),
    r("recruiter", "Recruiter call", "screen", 20, "A recruiter", "Background, motivation and logistics."),
    r("technical", "Technical interview", "technical", 45, "An engineer from the team", "A coding problem and questions on your projects.", { focus: ["problem_solving"] }),
    r("design", "System design", "design", 45, "A senior engineer", "Design a small service and discuss trade-offs.", { focus: ["system_design"] }),
    r("manager", "Hiring manager", "behavioural", 30, "The hiring manager", "Ownership, teamwork and your questions."),
  ],
  data: [
    oa("Online SQL and statistics test", 45, "SQL and statistics questions on a testing platform."),
    r("recruiter", "Recruiter call", "screen", 20, "A recruiter", "Background and motivation."),
    r("technical", "Technical interview", "technical", 45, "A data scientist", "SQL, statistics and one of your projects.", { focus: ["sql_data", "statistics"] }),
    r("ml-case", "ML case", "design", 45, "A senior data scientist", "Design a model for a business problem.", { focus: ["modelling"] }),
    r("manager", "Hiring manager", "behavioural", 30, "The hiring manager", "Stakeholders, messy data and your questions."),
  ],
  consulting: [
    oa("Online test", 60, "Numerical and logical reasoning."),
    r("first", "First round", "case", 60, "A consultant", "One or two interviewer-led cases with a short fit question."),
    r("final", "Final round", "final", 90, "A partner", "A partner case and a personal-impact discussion.", { focus: ["synthesis", "fit"] }),
  ],
  finance: [
    oa("Online test", 45, "Numerical and verbal reasoning."),
    r("first", "First round", "technical", 45, "An associate", "Motivation and technical questions.", { focus: ["accounting", "motivation"] }),
    r("superday", "Superday", "final", 120, "Several bankers", "Back-to-back interviews: technicals, a deal discussion and fit."),
  ],
  product: [
    r("recruiter", "Recruiter call", "screen", 25, "A recruiter", "Motivation and background."),
    r("product", "Product sense", "case", 45, "A product manager", "Design or improve a product.", { focus: ["product_sense"] }),
    r("execution", "Metrics & execution", "technical", 45, "A product manager", "Define and debug a metric, then prioritise.", { focus: ["metrics", "prioritisation"] }),
    r("manager", "Hiring manager", "behavioural", 30, "The hiring manager", "Working with engineers and your questions."),
  ],
  hardware: [
    r("phone", "Phone screen", "screen", 30, "The hiring manager", "Your projects and some basics."),
    r("technical", "Technical interview", "technical", 60, "An engineer from the team", "Fundamentals and a design question.", { focus: ["fundamentals"] }),
    r("deep-dive", "Project deep-dive", "deep_dive", 45, "Two engineers", "Present a past project, then questions.", { focus: ["design"] }),
  ],
  research: [
    r("recruiter", "Recruiter call", "screen", 30, "A recruiter", "Background and motivation."),
    r("talk", "Research talk", "deep_dive", 60, "The research team", "Present your main research, then questions.", { focus: ["research_depth"] }),
    r("technical", "Methods discussion", "technical", 60, "Two researchers", "Methods, limitations and what you'd study next.", { focus: ["methods", "vision"] }),
  ],
  quant: [
    oa("Online maths test", 30, "Timed mental arithmetic and probability."),
    r("phone", "Phone interview", "technical", 45, "A trader", "Probability and expected value, out loud.", { focus: ["probability", "quant"] }),
    r("final", "Final round", "final", 180, "Traders and researchers", "A market-making game and more probability.", { focus: ["decisions"] }),
  ],
  behavioural: [
    r("recruiter", "Recruiter call", "screen", 20, "A recruiter", "Background, motivation and logistics."),
    r("manager", "Hiring manager", "behavioural", 45, "The hiring manager", "Past situations, motivation and your questions."),
    r("team", "Team interview", "behavioural", 30, "Future colleagues", "How you work with others."),
  ],
};

// ---------- Lookups ----------

export function companyFor(slug?: string, name?: string): Company | undefined {
  return COMPANIES.find((c) => (slug && c.slug === slug) || (name && c.name.toLowerCase() === name.toLowerCase()));
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** A company named by the candidate or an ad: "Northwind", "northwind payments", "Alder Street Trading AG". */
export function findCompany(name?: string): Company | undefined {
  const n = norm(name ?? "");
  if (n.length < 3) return undefined;
  const startsWithWord = (a: string, b: string) => a === b || a.startsWith(`${b} `);
  return (
    COMPANIES.find((c) => norm(c.name) === n || c.slug === n) ??
    COMPANIES.find((c) => startsWithWord(norm(c.name), n) || startsWithWord(n, norm(c.name)))
  );
}

export function guideFor(slug?: string, roleId?: string): { company: Company; role: RoleGuide } | undefined {
  const company = companyFor(slug);
  const role = company?.roles.find((x) => x.id === roleId);
  return company && role ? { company, role } : undefined;
}

export function allGuides() {
  return COMPANIES.flatMap((company) => company.roles.map((role) => ({ key: `${company.slug}/${role.id}`, company, role })));
}

export const isSimulated = (round: Round) => round.type !== "assessment";

export function typicalRounds(field: FieldId): Round[] {
  return TYPICAL[field];
}

/** The rounds for a job: its company guide when there is one, otherwise the usual process for the field. */
export function processFor(job: Pick<Job, "companySlug" | "roleId" | "field" | "roleField">) {
  const guide = guideFor(job.companySlug, job.roleId);
  if (guide) return { source: "guide" as const, rounds: guide.role.rounds, ...guide };
  return { source: "typical" as const, rounds: typicalRounds(job.roleField ?? job.field), company: companyFor(job.companySlug), role: undefined };
}

const GENERIC = new Set(["intern", "internship", "junior", "senior", "graduate", "programme", "program", "the", "and", "for", "with"]);
const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z&]+/)
    .filter((w) => w.length > 1 && !GENERIC.has(w));

/** Best matching role guide at a company for a job title. Without a field, the title alone has to point to one role. */
export function matchRole(company: Company, title: string, field?: FieldId): RoleGuide | undefined {
  const t = new Set(words(title));
  const scored = company.roles.map((role) => ({
    role,
    score: words(role.title).filter((w) => t.has(w)).length + (field && role.field === field ? 1 : 0),
  }));
  const top = Math.max(0, ...scored.map((x) => x.score));
  const best = scored.filter((x) => x.score === top);
  if (top >= 2) return best[0].role;
  if (!field) return top === 1 && best.length === 1 ? best[0].role : undefined;
  const sameField = company.roles.filter((x) => x.field === field);
  return sameField.length === 1 ? sameField[0] : undefined;
}

export function jobAdFor(company: Company, role: RoleGuide) {
  return `${role.title}
${company.name} · ${role.location ?? company.location} · ${role.team}

${company.about} ${role.summary}

What you'll do
${role.duties.map((d) => `- ${d}`).join("\n")}

What we look for
${role.requirements.map((d) => `- ${d}`).join("\n")}`;
}

export function jobFromGuide(company: Company, role: RoleGuide): Job {
  return {
    title: role.title,
    company: company.name,
    companySlug: company.slug,
    roleId: role.id,
    location: role.location ?? company.location,
    level: role.level,
    field: role.field,
    roundType: role.rounds.find(isSimulated)?.label ?? "Interview",
    summary: `${company.about} ${role.summary}`,
    requirements: role.requirements,
    keyterms: [company.name, ...role.topics.map((t) => t.name)].slice(0, 12),
  };
}

/** Recruiter calls and behavioural rounds run on the behavioural model; others on the role's field. */
export function roundField(round: Round, roleField: FieldId): FieldId {
  if (round.field) return round.field;
  return round.type === "screen" || round.type === "behavioural" ? "behavioural" : roleField;
}

export function roundRef(rounds: Round[], id: string): InterviewRound | undefined {
  const i = rounds.findIndex((x) => x.id === id);
  if (i < 0) return undefined;
  const x = rounds[i];
  return { id: x.id, label: x.label, type: x.type, detail: x.detail, minutes: x.minutes, with: x.with, number: i + 1, total: rounds.length };
}

/** Closest practice length to the real round. */
export function lengthForRound(round?: Round): Length {
  const m = round?.minutes ?? 45;
  return m <= 25 ? "short" : m <= 40 ? "standard" : "long";
}

/** Interviewers for a job: people at the company first, then the general ones. */
export function interviewersFor(personas: Persona[], companySlug?: string) {
  const atCompany = personas.filter((p) => companySlug && p.companySlug === companySlug);
  const generic = personas.filter((p) => p.kind === "general" || p.kind === "senior");
  return [...atCompany, ...generic];
}

/** Who should run a round by default. */
export function pickInterviewer(round: Round | undefined, personas: Persona[], field: FieldId): string {
  if (round?.interviewer && personas.some((p) => p.id === round.interviewer)) return round.interviewer;
  const general = personas.find((p) => p.kind === "general")?.id ?? personas[0]?.id ?? "";
  if (!round || round.type === "screen") return general;
  if (round.type === "behavioural") return personas.find((p) => p.kind === "verified")?.id ?? general;
  return personas.find((p) => p.kind === "role_based" && p.fields.includes(field))?.id ?? general;
}

/** "the technical interview", "the system design round". */
export function roundPhrase(label: string) {
  const l = label.toLowerCase();
  return /(call|interview|round|screen|review|session|talk|panel|case|superday|deep-dive|discussion|test)$/.test(l) ? l : `${l} round`;
}

/** One line describing the process, with assessments marked. */
export function processLine(rounds: Round[]) {
  return rounds.map((x) => (isSimulated(x) ? x.label : `${x.label} (online assessment)`)).join(" → ");
}

export const ROUND_TYPE_LABEL: Record<Round["type"], string> = {
  assessment: "Online assessment",
  screen: "Screening",
  technical: "Technical",
  design: "Design",
  deep_dive: "Deep-dive",
  case: "Case",
  behavioural: "Behavioural",
  final: "Final round",
};
