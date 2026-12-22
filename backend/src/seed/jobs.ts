// Five invented jobs, and the sentences candidates use for them.
// `strong` proves the criterion, `partial` only hints at it. {n} and {p} become random numbers.
import type { JobInput } from '../../../shared/types.ts'

type Wording = { strong: string[]; partial: string[] }
export type SeedJob = {
  id: string
  input: JobInput
  titles: string[] // what these candidates call themselves, from junior to senior
  skills: string[]
  wording: Record<string, Wording> // by criterion id
  filler: string[] // true for anybody, so it proves nothing
}

type CriterionRow = [id: string, label: string, description: string, weight: number, required: boolean, strong: string[], partial: string[]]

function job(id: string, title: string, description: string, titles: string[], skills: string[], rows: CriterionRow[], filler: string[]): SeedJob {
  const criteria = rows.map(([id, label, description, weight, required]) => ({ id, label, description, weight, required }))
  const wording = Object.fromEntries(rows.map(([id, , , , , strong, partial]) => [id, { strong, partial }]))
  return { id, input: { title, description, status: 'OPEN', criteria }, titles, skills, wording, filler }
}

export const seedJobs: SeedJob[] = [
  job(
    'backend-engineer',
    'Backend Engineer',
    'You will design, build and run the services behind our ordering platform. Most of the code is Node.js with TypeScript, the data lives in PostgreSQL, and everything runs on AWS. You will own features from the first design note to the alert that wakes you up, and you will review the work of two junior engineers.',
    ['Junior Backend Developer', 'Backend Developer', 'Backend Engineer', 'Senior Backend Engineer'],
    ['Node.js', 'TypeScript', 'Express', 'PostgreSQL', 'Redis', 'AWS', 'Docker', 'RabbitMQ', 'Jest', 'GraphQL', 'Socket.io', 'Linux'],
    [
      ['node', 'Node.js in production', 'Has built and run Node.js services that real customers used', 5, true,
        ['Built {n} Node.js services in TypeScript that handle {p}00 requests a second for paying customers', 'Moved the checkout API from PHP to Node.js and cut its response time by {p}%', 'Ran the Node.js order service in production for {n} years, including on-call duty'],
        ['Wrote small Node.js scripts to tidy up log files', 'Completed an online course in Node.js and Express']],
      ['sql', 'SQL and data modelling', 'Has designed tables and tuned slow queries in a relational database', 4, true,
        ['Designed the PostgreSQL schema for invoices and tuned {p} slow queries with better indexes', 'Split a {p} million row orders table into partitions with no downtime', 'Cut the nightly report from {p} minutes to {n} by rewriting its SQL joins'],
        ['Used SQL to pull weekly numbers for the support team', 'Familiar with basic MySQL queries']],
      ['cloud', 'Cloud experience', 'Has deployed and operated services on AWS or a similar cloud', 3, true,
        ['Deployed {n} services to AWS with ECS, SQS and S3, and kept the monthly bill under budget', 'Moved the image pipeline to AWS Lambda, which cut its cost by {p}%', 'Set up AWS alarms and dashboards for {p} services'],
        ['Hosted a personal website on AWS', 'Attended an AWS introduction day']],
      ['testing', 'Automated testing', 'Writes automated tests as part of normal work', 3, false,
        ['Raised test coverage of the payments module from {p}% to 9{n}% with Jest', 'Wrote contract tests that stopped {n} breaking API changes before release', 'Added {p} integration tests that run on every pull request'],
        ['Tested new features by hand before each release', 'Interested in test-driven development']],
      ['queues', 'Asynchronous processing', 'Has used queues or events to move slow work out of requests', 3, false,
        ['Moved email sending to a RabbitMQ queue with retries, which ended {p} timeouts a day', 'Built an event pipeline on SQS that processes {p},000 messages an hour', 'Made the stock updates safe to repeat, so a message delivered twice changes nothing'],
        ['Read about event-driven systems and presented the idea to the team', 'Helped restart the message broker after outages']],
      ['mentoring', 'Mentoring', 'Has guided or reviewed the work of less experienced engineers', 2, false,
        ['Mentored {n} junior developers through weekly pairing sessions', 'Led code review for a team of {n} and wrote its review checklist', 'Ran the onboarding of {n} new engineers in one year'],
        ['Answered questions from interns', 'Helped a colleague prepare a talk']],
    ],
    ['Wrote API documentation that partner teams still use', 'Joined daily stand-ups and fortnightly planning', 'Fixed {p} customer bugs in the first quarter', 'Worked with product managers to plan the next release', 'Upgraded {n} old libraries with known security problems', 'Took part in the company hack week'],
  ),
  job(
    'data-analyst',
    'Data Analyst',
    'You will turn raw sales and support data into answers that managers act on. You will write SQL every day, build dashboards people trust, and explain what a number means and what it does not. We run many small experiments, so a good feel for statistics matters as much as tidy charts.',
    ['Junior Data Analyst', 'Reporting Analyst', 'Data Analyst', 'Senior Data Analyst'],
    ['SQL', 'Python', 'pandas', 'Excel', 'Tableau', 'Power BI', 'dbt', 'BigQuery', 'Statistics', 'Looker', 'R', 'Airflow'],
    [
      ['sql', 'Advanced SQL', 'Writes complex SQL, such as window functions, as daily work', 5, true,
        ['Wrote window-function queries over {p} million sales rows to find repeat buyers', 'Replaced {p} copied spreadsheets with one tested set of SQL models', 'Tuned the daily revenue query from {p} minutes to under {n}'],
        ['Changed the dates in existing SQL reports', 'Learned SELECT and JOIN in a weekend workshop']],
      ['dashboards', 'Dashboards', 'Has built dashboards that other teams use to decide', 4, true,
        ['Built {n} Tableau dashboards that {p} store managers open every morning', 'Designed the Power BI board report used in {p} monthly meetings', 'Rebuilt the churn dashboard with the support team, and its use grew by {p}%'],
        ['Kept the colours of the monthly charts consistent', 'Viewed Tableau reports prepared by the central team']],
      ['python', 'Python for analysis', 'Uses Python and pandas to clean and study data', 3, true,
        ['Cleaned {p} supplier files a week with a pandas script that replaced manual work', 'Forecast weekly demand in Python with an average error of {n}%', 'Packaged {n} notebooks into scheduled Python jobs'],
        ['Followed a beginner Python tutorial', 'Ran Python notebooks written by a colleague']],
      ['experiments', 'Experiment design', 'Has planned and read A/B tests correctly', 4, false,
        ['Planned {p} A/B tests, including the sample size before each one started', 'Stopped a pricing test that looked like a win but was within normal noise', 'Taught {n} product teams how to read confidence intervals'],
        ['Collected survey answers for a marketing test', 'Curious about A/B testing']],
      ['stakeholders', 'Explaining results', 'Presents findings to people who are not analysts', 3, false,
        ['Presented findings to the board every quarter for {n} years', 'Wrote a one-page weekly summary read by {p} managers', 'Persuaded the sales team to drop a product line that lost money in {n} regions'],
        ['Sat in on quarterly business reviews', 'Sent data files to other teams on request']],
      ['quality', 'Data quality', 'Has found and prevented errors in data', 2, false,
        ['Added {p} automatic checks that catch missing and duplicated rows before anyone sees them', 'Traced a {p}% gap in revenue to a time zone error and fixed it at the source', 'Wrote the definitions behind {p} company metrics'],
        ['Reported wrong numbers to the data team', 'Checked totals by hand at month end']],
    ],
    ['Answered around {p} data requests a month', 'Kept the shared folder of reports in order', 'Joined the weekly planning meeting of the sales team', 'Prepared slides for the yearly review', 'Moved old reports to the new template', 'Helped choose a survey tool'],
  ),
  job(
    'devops-engineer',
    'DevOps Engineer',
    'You will keep our platform easy to change and hard to break. That means owning the build pipelines, the Kubernetes clusters and the cloud accounts, writing everything as code, and leading the response when something fails. You will work closely with six product teams who deploy many times a day.',
    ['Systems Administrator', 'Cloud Engineer', 'DevOps Engineer', 'Senior DevOps Engineer'],
    ['Kubernetes', 'Terraform', 'AWS', 'Docker', 'Linux', 'GitHub Actions', 'Prometheus', 'Grafana', 'Helm', 'Bash', 'Python', 'Ansible'],
    [
      ['kubernetes', 'Kubernetes', 'Has run Kubernetes clusters in production', 5, true,
        ['Ran {n} production Kubernetes clusters with {p} services on them', 'Upgraded Kubernetes across {n} versions without a customer noticing', 'Moved {p} services from virtual machines to Kubernetes in {n} months'],
        ['Tried Kubernetes on a laptop with minikube', 'Watched the platform team set up Kubernetes']],
      ['iac', 'Infrastructure as code', 'Manages cloud resources with Terraform or a similar tool', 4, true,
        ['Wrote {p} Terraform modules that every product team now uses', 'Brought {n} hand-made AWS accounts under Terraform with no outage', 'Reviewed every Terraform change for {n} product teams'],
        ['Read Terraform plans before meetings', 'Kept a list of servers in a spreadsheet']],
      ['pipelines', 'Build and release pipelines', 'Has built pipelines that test and deploy automatically', 4, true,
        ['Built the GitHub Actions pipeline that ships {p} releases a week', 'Cut build time from {p} minutes to {n} by caching and splitting the tests', 'Added automatic rollback, which ended {n} long outages a year'],
        ['Started releases by hand from a checklist', 'Restarted failed builds']],
      ['monitoring', 'Monitoring and alerts', 'Has set up monitoring that finds problems before customers do', 3, false,
        ['Set up Prometheus and Grafana for {p} services and removed {p} noisy alerts', 'Defined service targets with {n} teams and reported on them monthly', 'Reduced the time to notice an outage from {p} minutes to {n}'],
        ['Looked at Grafana charts during incidents', 'Forwarded alerts to the right team']],
      ['incidents', 'Incident response', 'Has led the response to serious outages', 3, false,
        ['Led the response to {p} serious incidents and wrote every review', 'Ran practice outages each quarter for {n} teams', 'Shared the on-call rota for {n} years and halved the number of night calls'],
        ['Took notes during incident calls', 'Read past incident reports']],
      ['security', 'Security basics', 'Applies least privilege, patching and secret management', 3, false,
        ['Moved {p} passwords out of code and into a secret manager', 'Cut admin access from {p} people to {n} and set up yearly checks', 'Patched {p} servers within a day of a critical warning'],
        ['Completed the yearly security training', 'Changed shared passwords when people left']],
    ],
    ['Wrote runbooks for common problems', 'Helped developers debug their containers', 'Kept the server room tidy and labelled', 'Compared the prices of {n} hosting companies', 'Ordered laptops for {p} new joiners', 'Joined the weekly platform meeting'],
  ),
  job(
    'product-designer',
    'Product Designer',
    'You will design the tools our customers use every working day. You will talk to users each week, sketch many options before choosing one, and stay with a feature until it is live and measured. You will look after the design system together with three front-end engineers.',
    ['Graphic Designer', 'UI Designer', 'Product Designer', 'Senior Product Designer'],
    ['Figma', 'Prototyping', 'User research', 'Design systems', 'Accessibility', 'HTML', 'CSS', 'Usability testing', 'Illustration', 'Framer', 'Workshops', 'Typography'],
    [
      ['research', 'User research', 'Has planned and run research with real users', 5, true,
        ['Interviewed {p} customers in one year and turned what they said into a clear roadmap', 'Ran usability tests with {n} people before every major release', 'Set up a panel of {p} customers who test new ideas each month'],
        ['Read research reports from an outside agency', 'Asked friends to try an early version']],
      ['product', 'Shipped product work', 'Has designed features that went live and were measured', 5, true,
        ['Redesigned the sign-up flow, and completion rose by {p}%', 'Designed and shipped the booking calendar used by {p},000 people a week', 'Took {n} features from sketch to launch in one year'],
        ['Made concept screens for a school project', 'Designed posters and event banners']],
      ['system', 'Design systems', 'Has built or maintained a shared component library', 4, true,
        ['Built a Figma library of {p} components that {n} teams use', 'Documented {p} components with rules for when not to use them', 'Merged {n} button styles into one and kept it that way'],
        ['Used the company component library', 'Collected screenshots of good interfaces']],
      ['accessibility', 'Accessibility', 'Designs for keyboard, screen reader and low-vision users', 3, false,
        ['Fixed {p} contrast and keyboard problems found in an accessibility audit', 'Tested the checkout with {n} screen reader users and changed it after each session', 'Wrote the accessibility checklist that every design now passes'],
        ['Heard a talk about accessible colours', 'Added descriptions to some images']],
      ['prototyping', 'Prototyping', 'Uses prototypes to test ideas early', 3, false,
        ['Built clickable prototypes that saved {n} weeks of engineering on a feature nobody wanted', 'Coded {n} working prototypes in HTML and CSS for user tests', 'Tested {p} prototype versions of the search page'],
        ['Drew wireframes on paper', 'Learned the basics of Framer']],
      ['collaboration', 'Working with engineers', 'Works closely with engineers until release', 2, false,
        ['Sat with {n} engineers every day and reviewed each build before release', 'Wrote specs that cut design questions during development by {p}%', 'Ran weekly design reviews with engineers from {n} teams'],
        ['Sent final files to the developers', 'Met the engineering team once a quarter']],
    ],
    ['Prepared artwork for social media', 'Kept the shared design folder in order', 'Presented work at the monthly company meeting', 'Chose photographs for the yearly report', 'Updated {p} help-centre images', 'Joined a local design meetup'],
  ),
  job(
    'customer-success-manager',
    'Customer Success Manager',
    'You will look after about forty business customers from their first week to their renewal. You will teach them the product, notice early when something is going wrong, and bring what they tell you back to the product team. Clear writing and calm handling of difficult calls matter more than sales talk.',
    ['Support Specialist', 'Account Coordinator', 'Customer Success Manager', 'Senior Customer Success Manager'],
    ['Salesforce', 'HubSpot', 'Zendesk', 'Onboarding', 'Renewals', 'Negotiation', 'Excel', 'Public speaking', 'Writing', 'Gainsight', 'Webinars', 'SQL'],
    [
      ['accounts', 'Managing accounts', 'Has owned a group of business customers', 5, true,
        ['Looked after {p} business customers worth {n} million a year', 'Owned the {n} largest accounts and met each of them every month', 'Took over {p} neglected accounts and kept all but {n} of them'],
        ['Updated customer records in Salesforce', 'Covered for an account manager on holiday']],
      ['retention', 'Renewals and retention', 'Has a measured record of keeping customers', 5, true,
        ['Kept 9{n}% of customers over {n} years', 'Cut lost customers by {p}% with an early warning list', 'Closed {p} renewals in one year without a discount'],
        ['Sent renewal reminders by email', 'Listed the reasons customers gave for leaving']],
      ['onboarding', 'Onboarding customers', 'Has led new customers to their first success', 4, true,
        ['Led the onboarding of {p} new customers and cut the time to first use to {n} days', 'Built a {n}-step onboarding plan that the whole team follows', 'Trained {p} customer teams in live sessions'],
        ['Sent welcome emails', 'Booked rooms for customer training']],
      ['feedback', 'Bringing back feedback', 'Turns customer problems into product changes', 3, false,
        ['Grouped {p} customer requests into {n} clear proposals, and the product team built most of them', 'Ran a monthly meeting between customers and engineers for {n} years', 'Proved with {p} call notes that the export screen was the main cause of complaints'],
        ['Passed complaints on to the product team', 'Filled in the yearly feedback form']],
      ['difficult', 'Difficult conversations', 'Has handled upset customers and serious complaints well', 3, false,
        ['Won back {n} customers who had already given notice', 'Handled the calls to {p} customers after a two-day outage', 'Wrote the guide the team uses for angry calls'],
        ['Listened in on complaint calls', 'Stayed polite with customers at the front desk']],
      ['data', 'Working with data', 'Uses usage data to decide which customers need help', 2, false,
        ['Built a health score from {n} usage numbers that spotted {p}% of lost customers early', 'Checked usage reports every week and called the {n} quietest customers', 'Showed with data that a second training session raised use by {p}%'],
        ['Copied weekly numbers into a slide', 'Knows how to filter a spreadsheet']],
    ],
    ['Answered around {p} support tickets a week', 'Wrote {p} help-centre articles', 'Organised the yearly customer day', 'Joined the weekly sales call', 'Translated guides for {n} markets', 'Kept the team calendar up to date'],
  ),
]
