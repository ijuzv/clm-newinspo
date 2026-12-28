/**
 * Software Mind–style MSA body sections (English).
 * Dynamic party names are injected at render time.
 */
import type { MsaParty } from './msa-parties.js';
import { blank } from './msa-parties.js';

export type MsaClauseBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'para'; text: string }
  | { kind: 'bullet'; text: string };

export function buildMsaClauseBlocks(input: {
  serviceProvider: MsaParty;
  customer: MsaParty;
  onsiteLocation?: string | null;
}): MsaClauseBlock[] {
  const sp = input.serviceProvider.legalName;
  const onsite = blank(input.onsiteLocation, 12);

  const blocks: MsaClauseBlock[] = [
    { kind: 'heading', text: 'WHEREAS' },
    {
      kind: 'bullet',
      text: `(A) Service Provider is a software house company providing innovative IT solutions and highest quality of services to clients in industries such as telecommunications, modern media and education;`,
    },
    {
      kind: 'bullet',
      text: `(B) The Customer is a ${blank(input.customer.description, 24)} interested in hiring services to be performed by Service Provider;`,
    },
    {
      kind: 'bullet',
      text: `(C) Service Provider has agreed to provide certain IT services based on customers' requirements to the Customer and/or any affiliated entities;`,
    },
    {
      kind: 'bullet',
      text: `(D) By this Agreement the Parties wish to regulate the terms and conditions under which Service Provider provides such services.`,
    },

    { kind: 'heading', text: 'DEFINITIONS' },
    {
      kind: 'bullet',
      text: `a. Agreement – means this Master Agreement, including Schedules and executed Statements of Work which shall all be deemed a one single contract;`,
    },
    {
      kind: 'bullet',
      text: `b. Consultant – means the person(s) delegated by Service Provider to provide services under this Agreement and executed Statement of Work;`,
    },
    {
      kind: 'bullet',
      text: `c. Statement of Work or SOW – means an order for Service Provider's services, executed by the Parties. Each Statement of Work shall specify: the scope of services (work) and its description, deliverables, period of Statement of Work, number of Service Providers providing services, the model of cooperation (especially: onsite/offsite model), working hours' definition, fees (fixed price or time and material basis), and other necessary details. The template of the Statement of Work is included in the Schedule number 1 to this Agreement;`,
    },
    {
      kind: 'bullet',
      text: `d. Working Day – means each day from Monday to Friday during Working Hours, with the exception of bank holidays in India;`,
    },
    {
      kind: 'bullet',
      text: `e. Working Hours – means hours from 10 am till 6 pm in India during a Working Day.`,
    },

    { kind: 'heading', text: '1. SERVICES AND SCOPE OF WORK' },
    {
      kind: 'para',
      text: `1.1 Services. This Agreement establishes rules for the performance of Information and Technology (IT) services by Service Provider for the Customer. Service Provider agrees to provide to the Customer IT services as are described on such Statements of Work as are executed from time-to-time by both Parties to this Agreement.`,
    },
    {
      kind: 'para',
      text: `1.2 Scope of Work. The specific scope of ordered works shall be described in a Statement of Work.`,
    },
    {
      kind: 'para',
      text: `1.3 Statement of Work. Statement of Work is considered to be agreed if signed by both Parties. Statement of Work may be transmitted in electronic form (via e-mail). The template of Statement of Work is specified in Schedule no. 1 to this Agreement.`,
    },

    { kind: 'heading', text: '2. DUTIES OF THE PARTIES' },
    {
      kind: 'para',
      text: `2.1 Duties. While performing each Statement of Work and its obligations under this Agreement:`,
    },
    { kind: 'para', text: `a. Service Provider shall:` },
    {
      kind: 'bullet',
      text: `i. provide an adequate team of Consultants to complete the services specified in the Statement of Work within the time frame set forth in the Schedule;`,
    },
    {
      kind: 'bullet',
      text: `ii. if the fee is calculated on a time and materials basis, provide the Customer's Project Manager time sheet for each month of service performance, specifying works rendered in previous month by Consultants and man-hours spent by each Consultant on performance of the abovementioned works;`,
    },
    { kind: 'para', text: `b. Customer shall:` },
    {
      kind: 'bullet',
      text: `iii. provide Service Provider and Consultants with the data and details necessary for the performance by Service Provider of the services. If so agreed in a SOW, Customer shall provide Consultants with specific software required to perform the services;`,
    },
    {
      kind: 'bullet',
      text: `iv. verify monthly time sheets provided by Service Provider. Customer shall reasonable pursue to notify Service Provider of any objections to time sheet within five (5) business days after receiving the time sheet. Unless any objections are notified, time sheet is considered to be accepted, however, failing to notify within aforementioned period by Customer does not relieve Service Provider of any of its liabilities or responsibilities hereunder;`,
    },
    {
      kind: 'bullet',
      text: `v. provide agreed fee for Service Provider for ordered services.`,
    },
    {
      kind: 'para',
      text: `2.2 Monitoring. The scope of works, time schedule and resources provided by Service Provider according to each Statement of Work should be reviewed on a monthly basis and adjusted by mutual agreement between the Customer and Service Provider.`,
    },
    {
      kind: 'para',
      text: `2.3 Change in Resources. The Parties agree that any change in the resource structure will be discussed and mutually agreed in writing (email acceptance will be sufficient) between the Customer and Service Provider prior to the change taking place.`,
    },
    {
      kind: 'para',
      text: `2.4 Quality of services. Service Provider shall perform all services with high care, skill, foresight and diligence, in accordance with applicable professional standards currently recognized by its profession, and to the satisfaction of the Customer. In the case the Customer is dissatisfied with the quality of services performed by Service Provider, the Customer shall inform Service Provider's representative set out in Section 9 about its dissatisfaction. The Parties shall discuss the reasons of dissatisfaction and, as a first option, strive to mutually agree on possible remedies.`,
    },
    {
      kind: 'para',
      text: `2.4 Offsite/onsite model. The Offsite services shall be performed during Working Hours, unless otherwise specified in a relevant Statement of Work. The onsite staff shall work in ${onsite} at the Customer premises during its working hours, on each day from Monday till Friday with the exception of bank holidays in the place of performance of services. Unless otherwise agreed by the Parties, Service Providers and Service Provider subcontractors, shall observe the working hours, working rules, and policies of Customer while working on Customer's premises.`,
    },
    {
      kind: 'para',
      text: `2.5 Independent Contractor. Service Provider is an independent contractor. Neither Service Provider nor Consultants and other Service Provider's employees are, or shall be deemed for any purpose to be, employees of the Customer. The Customer shall not be responsible to Service Provider, Consultants, Service Provider employees or any governing body for any payroll-related taxes related to the performance of the services. Service Provider shall not act nor represent itself, directly or by implication, as an agent of the Customer and Service Provider shall have no authority to bind Customer with respect to third parties.`,
    },

    { kind: 'heading', text: '3. PROJECT MANAGEMENT' },
    {
      kind: 'para',
      text: `3.1 Project Manager Designation. Each Statement of Work shall contain details for the Customer's and Service Provider's Project Manager designation.`,
    },
    {
      kind: 'para',
      text: `3.2 Communication/teleconferences. The Parties state that, in order to maintain cooperation, teleconferences of the Parties' representatives will take place whenever requested by one of the Parties.`,
    },
    {
      kind: 'para',
      text: `3.3 Communication/e-mail. The Parties will report all remarks, reservations and suggestions in electronic form (via e-mail) to the Project Manager designated by each Party.`,
    },

    { kind: 'heading', text: '4. FEES' },
    {
      kind: 'para',
      text: `4.1 Fees. Service Provider agrees to invoice the Customer, monthly in arrears for services provided to the Customer by Service Providers under each Statement of Work which specifies that services performed thereunder are to be performed on a time and materials basis. Service Provider agrees to invoice the Customer for services provided to the Customer by Service Providers under each Statement of Work which specifies that services performed thereunder are to be performed on a fixed price basis in accordance with the schedule of payments set forth in the Statement of Work.`,
    },
    {
      kind: 'para',
      text: `4.2 Fee rates. Fee calculated on a time and materials basis shall be calculated on the basis of the number of man-hours that were contracted by the Customer and the relevant standard rate listed in the applicable Statement of Work. The Parties may agree on different rates in specific Statement of Work.`,
    },
    {
      kind: 'para',
      text: `4.3 Review of prices. After each 3 months period from execution of this Agreement Service Provider may demand in writing or via e-mail to review the prices provided in the Agreement if applicable exchange rate will change significantly during this 3-months period. Such new prices will apply only to new SOWs executed after the price change.`,
    },
    {
      kind: 'para',
      text: `4.4 Expenses. The Customer will pay Service Provider reasonable travelling and accommodation expenses where the Customer requests the Consultant to travel to provide the services, provided that wherever possible, the Consultant first notifies Customer and obtains Customer's prior written approval to the incurring of any such expenses. The Consultant must provide receipts to the Customer if requested. Further details regarding expenses, travel and accommodation are specified in the Statement of Work.`,
    },
    {
      kind: 'para',
      text: `4.5 Taxes. All prices do include taxes or duties that may be imposed on Service Provider by the government of competent jurisdiction.`,
    },
    {
      kind: 'para',
      text: `4.6 Payments. The Customer shall pay fees within 14 days starting from the reception of invoice issued according to aforementioned paragraphs. Fee shall be paid on a bank account mentioned in the invoice.`,
    },
    {
      kind: 'para',
      text: `4.7 Suspension of services. In case of any delay in excess of 21 days from the due date in the payment of the fees to Service Provider, Service Provider may, with a seven-day prior notice, withhold the performance of its services provided for the Customer until the Customer pays the overdue amount.`,
    },

    { kind: 'heading', text: '5. CONFIDENTIALITY' },
    {
      kind: 'para',
      text: `5.1 Confidential Information. All information in whatever form or mode of transmission and whether or not marked as confidential, which is disclosed by a Party ("Disclosing Party") to other Party ("Recipient") in connection with the performance of this Agreement, is "Confidential Information".`,
    },
    {
      kind: 'para',
      text: `5.2 Nondisclosure. The Recipients hereby undertake, not to at any time during or after the term of this Agreement or any Statement of Work disclose any Confidential Information to any third party.`,
    },
    {
      kind: 'para',
      text: `5.3 Need-to-know Basis. The Recipient may disclose Confidential Information to those of its employees or subcontractors who are bound by confidentiality terms that are no less restrictive than the ones in this Agreement and who necessarily should be involved in completion of the services.`,
    },
    {
      kind: 'para',
      text: `5.4 Exceptions. The restrictions on disclosure set out in this Agreement shall not apply to any of the Disclosing Party's Confidential Information which: (a) at the date of its disclosure by the Disclosing Party is in the public domain or which subsequently enters the public domain other than through unauthorized disclosure by the Recipient; (b) was in the Recipient's possession prior to the time of its disclosure by the Disclosing Party; (c) was received by the Recipient from a third party which is lawfully in possession of such Confidential Information and is not in breach of any confidential relationship with the Disclosing Party; (d) is independently developed by the Recipient; (e) is required to be disclosed by the Recipient by applicable law, regulation or authority order, in which event where lawful to do so the Recipient shall promptly notify the Disclosing Party.`,
    },
    {
      kind: 'para',
      text: `5.5 Proprietary Rights. To the extent not otherwise agreed hereunder or in the SOW, all Confidential Information disclosed by the Disclosing Party shall remain the exclusive and valuable property of the Disclosing Party.`,
    },
    {
      kind: 'para',
      text: `5.6 Notice on cooperation. The Party may refer to the other Party in advertising and promotional materials in connection with the sales and promotion of the Party products and services, excluding disclosure of detailed conditions of the Parties' cooperation.`,
    },

    { kind: 'heading', text: '6. INTELLECTUAL PROPERTY RIGHTS' },
    {
      kind: 'para',
      text: `6.1 With effect from the date when payment of the fees for the work is done, any and all deliverables of this work produced under this Agreement shall be the sole and exclusive property of, and all copyrights (including the right to modify and reassign) and other intellectual property rights to the same shall exclusively belong to the Customer, and Service Provider shall not have any right, title, interest or license therein, subject to specific provisions agreed by the Parties in the Statement of Work. The Customer is authorized to use deliverables till the due date of the relevant fee.`,
    },

    { kind: 'heading', text: '7. TERM AND TERMINATION' },
    {
      kind: 'para',
      text: `7.1 Term. This Agreement shall commence on the date of its execution and shall continue in full force and effect thereafter unless and until terminated in accordance with the provisions of this Agreement or any Statement of Work or until satisfactory completion of the services provided for herein and in all Statements of Work.`,
    },
    {
      kind: 'para',
      text: `7.2 Termination for convenience. Either Party may terminate this Agreement or Statement of Work with a prior written three-month notice.`,
    },
    {
      kind: 'para',
      text: `7.3 Immediate termination for cause. Either Party may terminate this Agreement and the Statements of Work (by written notice), either in full or in part, with immediate effect if the other Party materially breaches any term of this Agreement or Statement of Work which is irremediable or (if such breach is remediable) fails to remedy that breach within fourteen (14) days after being notified in writing to do so.`,
    },
    {
      kind: 'para',
      text: `7.4 Result of termination. In case of termination of the Statement of Work, the Party collects deliverables provided upon performance of the terminated Statement of Work, however the other Party shall pay fees for deliverables provided. Termination of this Agreement does not cause termination of executed Statements of Work the obligations under which are duly fulfilled at the effective date of termination.`,
    },

    { kind: 'heading', text: '8. INDEMNIFICATION AND LIABILITY' },
    {
      kind: 'para',
      text: `8.1 Indemnification. Service Provider shall indemnify, defend and hold Customer from and against any and all claims, demands, losses, damages, liabilities, costs and expenses (including reasonable attorneys' fees) arising out of or related to: (i) any claim made by Service Provider's agents, employees, or representatives; or (ii) any claim that Customer's use or receipt of services or work product provided hereunder infringes another's patent, copyright, trade secret or other proprietary or intellectual property rights.`,
    },
    {
      kind: 'para',
      text: `8.2 Solicitation. For a period of each Statement of Work and for a period of one (1) year after the completion or termination of each Statement of Work, Customer agrees to refrain from any solicitation of Consultants. "Solicitation" shall mean the initiation of contact with Service Provider's Consultant and pursuit of Service Provider's Consultant for employment or cooperation in different form.`,
    },
    {
      kind: 'para',
      text: `8.3 Limitation of liability. Notwithstanding anything to the contrary contained in this Agreement or Statement of Work, Service Provider's total liability under or related to this Agreement and Statement of Work is limited to direct money damages not exceeding the value of Statement of Work during its completion the liability arise. Notwithstanding anything to the contrary contained herein, Service Provider shall have no liability under or in any way related to this Agreement for any loss of profit or revenue or for any consequential, indirect, incidental, special, punitive, or exemplary damages, even if Service Provider is aware of the possibility of such loss or damages.`,
    },
    {
      kind: 'para',
      text: `8.4 Force Majeure. Neither Party will be liable to other Party for any failure or delay in performance due to force majeure event or any other cause beyond their respective control.`,
    },

    { kind: 'heading', text: '9. NOTICES' },
    {
      kind: 'para',
      text: `9.1 Any notice, request, demand or other communication to be given or made hereunder shall be in writing and addressed to the Party concerned at its address specified below and shall be effective upon receipt by such Party, including transmission via e-mail to authorized representatives.`,
    },
    {
      kind: 'para',
      text: `9.2 The relevant addresses of each Party for the purpose of this Agreement are as follows:`,
    },
    {
      kind: 'para',
      text: `Customer: ${blank(input.customer.legalName)}\nAddress: ${blank(input.customer.address, 40)}\nAttention: ${blank(input.customer.attention)}\nPhone: ${blank(input.customer.phone)} / Email: ${blank(input.customer.email)}`,
    },
    {
      kind: 'para',
      text: `Service Provider: ${blank(sp)}\nAddress: ${blank(input.serviceProvider.address, 40)}\nAttention: ${blank(input.serviceProvider.attention)}\nPhone: ${blank(input.serviceProvider.phone)} / Email: ${blank(input.serviceProvider.email)}`,
    },

    { kind: 'heading', text: '10. MISCELLANEOUS' },
    {
      kind: 'para',
      text: `10.1 Severability. If any provisions of this Agreement shall be held by a court of competent jurisdiction to be illegal, invalid or unenforceable, the remaining provisions shall remain in full force and effect. The Parties will try to modify this Agreement to the extent necessary to render it lawful and enforceable and as nearly as possible to reflect the intentions of the Parties originally embodied in this Agreement including the illegal or unenforceable provision.`,
    },
    {
      kind: 'para',
      text: `10.2 Waiver. Failure by either Party to enforce any provision of the Agreement shall not be deemed a waiver of that or any other provision.`,
    },
    {
      kind: 'para',
      text: `10.3 Conflict. If there is any conflict between the provisions of this Agreement and provisions of agreed Statement of Work, the provisions of the agreed Statement of Work govern.`,
    },
    {
      kind: 'para',
      text: `10.4 Assignment. Party may not assign this Agreement or any of its rights or obligations hereunder without the prior written consent of the other Party, and any such attempt at assignment shall be void. Each Party is entitled to assign this Agreement to its affiliates or in connection with a merger or acquisition procedure regarding thereof.`,
    },
    {
      kind: 'para',
      text: `10.5 Modifications. No modification, amendment, supplement to or waiver of this Agreement or any Schedule hereunder, or any of their provisions shall be binding upon the Parties hereto unless made in writing and duly signed by both parties.`,
    },
    {
      kind: 'para',
      text: `10.6 Laws and Disputes. This Agreement is governed by and construed in accordance with the laws of India. In the event of any dispute under this Agreement, the courts of Service Provider office shall have exclusive jurisdiction.`,
    },
    {
      kind: 'para',
      text: `10.7 Complete Agreement. This Agreement and each Statements of Work entered into hereunder set forth the entire, final and exclusive understanding of the Parties as to the subject matter therein and may not be modified except in a writing executed by both Parties. There are no representations, understandings or agreements hereto or thereto which are not fully expressed herein or therein.`,
    },
    {
      kind: 'para',
      text: `10.8 Trade Compliance. Service Provider shall obtain all necessary export and import licenses required in the fulfilment of the obligations of this Agreement.`,
    },
    {
      kind: 'para',
      text: `10.9 Obligation to Inform. Each Party shall promptly inform the other Party of any event which constitutes a breach of contract, adversely affects or may affect the performance of the Party, or which would be otherwise important for the other Party to be aware of.`,
    },
    {
      kind: 'para',
      text: `10.10 Counterparts. This Agreement is concluded in two counterparts, each of which is considered an original, but all of which together constitute one and the same instrument.`,
    },
    {
      kind: 'para',
      text: `IN WITNESS WHEREOF, the Parties hereto, each acting under due and proper authority, have executed this Agreement as of the date of the last signature below.`,
    },
  ];

  return blocks;
}
