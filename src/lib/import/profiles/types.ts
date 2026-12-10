export interface FieldProfile {
  targetField: string;
  label: string;
  required: boolean;
  aliases: string[];
  description?: string;
  sampleDetectors?: {
    isEmail?: boolean;
    isPhone?: boolean;
    isNumeric?: boolean;
    isDate?: boolean;
    customRegex?: RegExp;
  };
}

export interface LaneMappingProfile {
  entityType: string;
  uiConfig?: {
    singular: string;
    plural: string;
    importTitle: string;
  };
  fields: FieldProfile[];
}
