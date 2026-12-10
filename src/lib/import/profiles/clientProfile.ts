import { LaneMappingProfile } from "./types";

export const clientProfile: LaneMappingProfile = {
  entityType: "Client",
  uiConfig: {
    singular: "Client",
    plural: "Clients",
    importTitle: "Import Clients"
  },
  fields: [
    {
      targetField: "name",
      label: "Client Name",
      required: true,
      aliases: [
        "policy holder", "policy_holder", "policyholder", "policyholder name",
        "insured_name", "insured name", "full name / company name", "full name", "company name",
        "client name", "customer name", "name", "customer",
        "client", "insured", "applicant", "nama syarikat", "nama pelanggan", "nama penuh"
      ],
    },
    {
      targetField: "registeredName",
      label: "Registered / Corporate Name",
      required: false,
      aliases: [
        "billing entity", "billing_entity", "insured_name/billing entity",
        "policy_holder", "policy holder", "policyholder", "registered name", "registered_name",
        "corporate registered name", "company registered name", "legal name", "nama syarikat berdaftar"
      ]
    },
    {
      targetField: "clientNumber",
      label: "Client Number / Code",
      required: false,
      aliases: [
        "insured_code", "insured code", "insured_no", "insured no", "insured number", "insured_id",
        "client number", "client no", "client id", "customer no", "customer id", "client code",
        "customer code", "account no", "account number", "no pelanggan", "kod pelanggan"
      ]
    },
    {
      targetField: "clientType",
      label: "Client Type",
      required: false,
      aliases: [
        "insured_type", "insured type", "client type", "customer type", "entity type", "account type",
        "category", "client category", "customer class", "segment", "classification", "type",
        "jenis pelanggan", "jenis akaun"
      ]
    },
    {
      targetField: "idNumber",
      label: "ID / UEN / Reg / NRIC",
      required: false,
      aliases: [
        "uen", "uen no", "uen number", "nric / ssm reg no", "nric / ssm", "id no", "id number",
        "national id", "identity no", "nric", "ssm", "fin", "aadhar", "aadhaar", "pan", "emirates id",
        "registration no", "company reg no", "business reg no", "brn", "ssn", "passport", "no kad pengenalan"
      ]
    },
    {
      targetField: "phone",
      label: "Primary Phone",
      required: false,
      aliases: [
        "telephone1", "telephone 1", "telephone_1", "tel1", "tel 1", "tel_1", "mobile1", "phone1",
        "primary phone", "primary telephone", "contact phone", "contact no", "contact number", "phone",
        "phone no", "phone number", "tel", "telephone", "mobile", "no telefon"
      ],
      sampleDetectors: { isPhone: true }
    },
    {
      targetField: "alternatePhone",
      label: "Alternate / Mobile Phone",
      required: false,
      aliases: [
        "telephone2", "telephone 2", "telephone_2", "tel2", "tel 2", "tel_2", "mobile2", "phone2",
        "alt_phone", "alt phone", "alternate phone", "secondary phone", "cell", "no telefon 2"
      ],
      sampleDetectors: { isPhone: true }
    },
    {
      targetField: "fax",
      label: "Fax Number",
      required: false,
      aliases: ["fax", "fax no", "fax number", "telefax", "fax1", "fax2"]
    },
    {
      targetField: "email",
      label: "Primary Email",
      required: false,
      aliases: [
        "email_address", "email", "email id", "contact email", "primary email", "email1", "email 1",
        "e-mail", "emel"
      ],
      sampleDetectors: { isEmail: true }
    },
    {
      targetField: "alternateEmail",
      label: "Alternate Email",
      required: false,
      aliases: [
        "email_address_1", "email2", "email 2", "email_2", "alt_email", "alt email", "alternate email",
        "secondary email", "second email", "billing email"
      ],
      sampleDetectors: { isEmail: true }
    },
    {
      targetField: "contactPerson",
      label: "Primary Contact Person",
      required: false,
      aliases: [
        "contact_person1", "contact_person 1", "contact_person", "contact person", "contact person 1",
        "contact name", "contact", "pic", "person in charge", "primary contact", "attention to", "attn"
      ]
    },
    {
      targetField: "occupation",
      label: "Primary Designation / Title",
      required: false,
      aliases: [
        "position1", "position 1", "position_1", "designation1", "designation 1", "position",
        "designation", "industry / occupation", "occupation", "job", "profession", "title", "role", "jawatan"
      ]
    },
    {
      targetField: "contactPerson2",
      label: "Secondary Contact Person",
      required: false,
      aliases: [
        "contact_person2", "contact person 2", "contact_person 2", "contact_person_2",
        "secondary contact", "alternate contact", "contact2", "pic 2", "secondary pic"
      ]
    },
    {
      targetField: "designation2",
      label: "Secondary Designation",
      required: false,
      aliases: [
        "position2", "position 2", "position_2", "designation2", "designation 2",
        "secondary designation", "secondary position"
      ]
    },
    {
      targetField: "referredBy",
      label: "Referred By / Agent Name",
      required: false,
      aliases: [
        "agent name", "agent_name", "referred by", "referred_by", "referral", "agent",
        "broker", "introducer name", "introducer_name", "introducer", "business source", "business_source"
      ]
    },
    {
      targetField: "agentCode",
      label: "Agent / Introducer Code",
      required: false,
      aliases: [
        "agent_code", "agent code", "introducer code", "introducer_code", "broker code", "agent id"
      ]
    },
    {
      targetField: "address",
      label: "Address Line 1",
      required: false,
      aliases: [
        "address1", "address 1", "address_1", "address", "street", "street address", "mailing address",
        "billing address 1", "registered address", "office address", "company address", "alamat"
      ]
    },
    {
      targetField: "addressLine2",
      label: "Address Line 2 (Unit / Floor)",
      required: false,
      aliases: [
        "address2", "address 2", "address_2", "unit no",
        "unit number", "suite", "floor", "building", "building name", "block", "alamat 2"
      ]
    },
    {
      targetField: "addressLine3",
      label: "Address Line 3 (Building / Area)",
      required: false,
      aliases: [
        "address3", "address 3", "address_3", "alamat 3", "area", "district"
      ]
    },
    {
      targetField: "postalCode",
      label: "Postal Code",
      required: false,
      aliases: ["postal_code", "postal code", "postcode", "postal", "zip", "zip code", "zipcode", "pincode", "pin", "poskod"]
    },
    {
      targetField: "city",
      label: "City",
      required: false,
      aliases: ["city", "town", "district", "bandar", "daerah"]
    },
    {
      targetField: "state",
      label: "State",
      required: false,
      aliases: ["state", "province", "region", "negeri", "state / ut"]
    },
    {
      targetField: "country",
      label: "Country",
      required: false,
      aliases: ["country", "nation", "negara"]
    },
    {
      targetField: "annualTurnover",
      label: "Credit Limit / Turnover",
      required: false,
      aliases: [
        "credit_limit", "credit limit", "annual turnover", "turnover", "annual revenue", "revenue",
        "sales", "pendapatan tahunan"
      ],
      sampleDetectors: { isNumeric: true }
    },
    {
      targetField: "creditTerms",
      label: "Credit / Payment Terms",
      required: false,
      aliases: ["credit_terms", "credit terms", "payment terms", "terms of payment", "terms", "tempoh kredit"]
    },
    {
      targetField: "discount",
      label: "Commercial Discount (%)",
      required: false,
      aliases: ["discount", "discount %", "discount rate", "rebate", "diskaun"]
    },
    {
      targetField: "tags",
      label: "Client Tier / Segment",
      required: false,
      aliases: [
        "insured_tier", "insured tier", "tier", "client tier", "customer tier", "tags", "tag",
        "category", "segment", "classification", "vip"
      ]
    },
    {
      targetField: "status",
      label: "Record Status",
      required: false,
      aliases: ["status", "delete_flag", "delete flag", "active status", "record status", "active"]
    },
    {
      targetField: "notes",
      label: "Notes / Remarks",
      required: false,
      aliases: ["remarks", "notes", "comment", "comments", "catatan"]
    },
    {
      targetField: "dob",
      label: "Date of Birth",
      required: false,
      aliases: ["date_of_birth", "dob", "birth", "birthdate", "birthday", "tarikh lahir"],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "onboardDate",
      label: "Onboard / Incorporation Date",
      required: false,
      aliases: [
        "insured_onboard_date", "onboard date", "onboard_date", "incorporation date", "date of incorporation",
        "client since", "member since", "registration date", "creation_date"
      ],
      sampleDetectors: { isDate: true }
    },
    {
      targetField: "sourceRecordId",
      label: "Source Record ID",
      required: false,
      aliases: ["id", "client id", "client code", "customer id", "legacy id", "external id", "reference id", "source id", "system id", "row id"]
    }
  ]
};
