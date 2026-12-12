# Grill Them and Please Clarify

Grill Them is the open-source core. Please Clarify is the hosted product. An asker sends questions to a recipient, and the answers build lasting context about that person or client. This file fixes the words for that exchange.

## Language

### The exchange

**Asker**:
The person or business that asks. An agent can ask for them.
_Avoid_: Provider, sender, requester

**Recipient**:
The person a clarification is addressed to. Planned: an agent can draft the answers, and the recipient approves them.
_Avoid_: Answerer, respondent

**Clarification**:
One round of one or many questions, sent to one recipient. A clarification is waiting, answered or expired. A follow-up clarification links to the clarification before it.
_Avoid_: Session, request, form, grill (as a product word)

### What we keep

**Context**:
Saved facts about a business, a client or a person. Each fact keeps its source and a mark that shows if that party confirmed it. An approved answer becomes a confirmed fact.
_Avoid_: Client record, profile, memory

**Playbook**:
What a business wants to learn from every client, and how it likes to ask. The facts about the business itself are its context, not its playbook.
_Avoid_: Template, questionnaire

### Who we ask

**Client**:
A company or a solo person that a business asks over time. A client holds its clarifications and its context. Several clarifications to one client have no group name.
_Avoid_: Customer, account

**Contact**:
A person you can ask, at a client or on their own.
_Avoid_: Buddy (as a separate type), user

## Nicknames and pitch words

- **Grill** is the developer nickname for a clarification, and the name of the open-source skill. Do not use it in Please Clarify copy.
- **Buddy** is the Grill Them nickname for a personal contact. It is not a separate type.
- **Agentic KYC** is pitch shorthand. Do not use it in the product or in the code.
- **Session** means a sign-in, an agent connection or an agent chat in this code. Do not use it for a clarification.

## Words in the code today

The code uses older names for some of these words. A rename is build work for later.

| Glossary word | In the code today |
|---|---|
| Clarification | The `grills` table, and the MCP tools `ask_for_clarification` and `get_clarification`. The code stores the status "waiting" as `pending`. |
| Asker | `asker` |
| Recipient | `recipient` |
| Contact | The `grilling_buddies` table |
| Context | Not in the code yet. The `context` column on the `grills` table is a different thing. It holds a note that the asker sends with one clarification. |
| Playbook, Client | Not in the code yet |
