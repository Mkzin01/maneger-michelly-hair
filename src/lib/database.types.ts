
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "appointments": {
                  Row: {
                    "cancelled_at": string | null,"client_id": string,"confirmation_sent_at": string | null,"confirmed_at": string | null,"created_at": string,"duration_minutes": number,"ends_at": string,"expected_price": number | null,"id": string,"notes": string | null,"owner_id": string,"reminder_sent_at": string | null,"service_id": string | null,"service_name": string,"starts_at": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancelled_at"?: string | null,"client_id": string,"confirmation_sent_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"duration_minutes"?: number,"ends_at": string,"expected_price"?: number | null,"id"?: string,"notes"?: string | null,"owner_id"?: string,"reminder_sent_at"?: string | null,"service_id"?: string | null,"service_name": string,"starts_at": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "cancelled_at"?: string | null,"client_id"?: string,"confirmation_sent_at"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"duration_minutes"?: number,"ends_at"?: string,"expected_price"?: number | null,"id"?: string,"notes"?: string | null,"owner_id"?: string,"reminder_sent_at"?: string | null,"service_id"?: string | null,"service_name"?: string,"starts_at"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "appointments_client_id_owner_id_fkey"
      columns: ["client_id","owner_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "appointments_service_id_owner_id_fkey"
      columns: ["service_id","owner_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"client_photos": {
                  Row: {
                    "caption": string | null,"client_id": string,"created_at": string,"id": string,"kind": string,"owner_id": string,"storage_path": string,"taken_on": string,"treatment_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "caption"?: string | null,"client_id": string,"created_at"?: string,"id"?: string,"kind"?: string,"owner_id"?: string,"storage_path": string,"taken_on"?: string,"treatment_id"?: string | null
                  }
                  Update: {
                    "caption"?: string | null,"client_id"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"owner_id"?: string,"storage_path"?: string,"taken_on"?: string,"treatment_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_photos_client_id_owner_id_fkey"
      columns: ["client_id","owner_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "client_photos_treatment_id_owner_id_fkey"
      columns: ["treatment_id","owner_id"]
isOneToOne: false
      referencedRelation: "treatments"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "anonymized_at": string | null,"archived_at": string | null,"birth_date": string | null,"created_at": string,"full_name": string,"id": string,"instagram": string | null,"marketing_consent": boolean,"nif"?: string | null,"notes": string | null,"owner_id": string,"phone": string | null,"photo_consent": boolean,"registered_on": string,"technical_notes": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "anonymized_at"?: string | null,"archived_at"?: string | null,"birth_date"?: string | null,"created_at"?: string,"full_name": string,"id"?: string,"instagram"?: string | null,"marketing_consent"?: boolean,"nif"?: string | null,"notes"?: string | null,"owner_id"?: string,"phone"?: string | null,"photo_consent"?: boolean,"registered_on"?: string,"technical_notes"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "anonymized_at"?: string | null,"archived_at"?: string | null,"birth_date"?: string | null,"created_at"?: string,"full_name"?: string,"id"?: string,"instagram"?: string | null,"marketing_consent"?: boolean,"nif"?: string | null,"notes"?: string | null,"owner_id"?: string,"phone"?: string | null,"photo_consent"?: boolean,"registered_on"?: string,"technical_notes"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"consent_records": {
                  Row: {
                    "client_id": string,"consent_type": string,"granted": boolean,"id": string,"notes": string | null,"owner_id": string,"recorded_at": string,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"consent_type": string,"granted": boolean,"id"?: string,"notes"?: string | null,"owner_id"?: string,"recorded_at"?: string,"source"?: string
                  }
                  Update: {
                    "client_id"?: string,"consent_type"?: string,"granted"?: boolean,"id"?: string,"notes"?: string | null,"owner_id"?: string,"recorded_at"?: string,"source"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "consent_records_client_id_owner_id_fkey"
      columns: ["client_id","owner_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"contact_history": {
                  Row: {
                    "appointment_id": string | null,"channel": string,"client_id": string,"contacted_at": string | null,"created_at": string,"id": string,"message": string | null,"owner_id": string,"reason": string,"response": string | null,"service_id": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"channel"?: string,"client_id": string,"contacted_at"?: string | null,"created_at"?: string,"id"?: string,"message"?: string | null,"owner_id"?: string,"reason"?: string,"response"?: string | null,"service_id"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "appointment_id"?: string | null,"channel"?: string,"client_id"?: string,"contacted_at"?: string | null,"created_at"?: string,"id"?: string,"message"?: string | null,"owner_id"?: string,"reason"?: string,"response"?: string | null,"service_id"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "contact_history_appointment_id_owner_id_fkey"
      columns: ["appointment_id","owner_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "contact_history_client_id_owner_id_fkey"
      columns: ["client_id","owner_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "contact_history_service_id_owner_id_fkey"
      columns: ["service_id","owner_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount": number,"category": string,"created_at": string,"description": string,"id": string,"notes": string | null,"owner_id": string,"product_id": string | null,"spent_on": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"category": string,"created_at"?: string,"description": string,"id"?: string,"notes"?: string | null,"owner_id"?: string,"product_id"?: string | null,"spent_on"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"category"?: string,"created_at"?: string,"description"?: string,"id"?: string,"notes"?: string | null,"owner_id"?: string,"product_id"?: string | null,"spent_on"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_product_id_owner_id_fkey"
      columns: ["product_id","owner_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"maintenance_reminders": {
                  Row: {
                    "client_id": string,"created_at": string,"custom_interval_days": number | null,"dismissed": boolean,"id": string,"last_treatment_id": string | null,"last_treatment_on": string | null,"notes": string | null,"owner_id": string,"planned_next_on": string | null,"service_id": string,"snoozed_until": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"custom_interval_days"?: number | null,"dismissed"?: boolean,"id"?: string,"last_treatment_id"?: string | null,"last_treatment_on"?: string | null,"notes"?: string | null,"owner_id"?: string,"planned_next_on"?: string | null,"service_id": string,"snoozed_until"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"custom_interval_days"?: number | null,"dismissed"?: boolean,"id"?: string,"last_treatment_id"?: string | null,"last_treatment_on"?: string | null,"notes"?: string | null,"owner_id"?: string,"planned_next_on"?: string | null,"service_id"?: string,"snoozed_until"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "maintenance_reminders_client_id_owner_id_fkey"
      columns: ["client_id","owner_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "maintenance_reminders_last_treatment_id_owner_id_fkey"
      columns: ["last_treatment_id","owner_id"]
isOneToOne: false
      referencedRelation: "treatments"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "maintenance_reminders_service_id_owner_id_fkey"
      columns: ["service_id","owner_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"client_id": string | null,"created_at": string,"id": string,"method": string,"notes": string | null,"owner_id": string,"paid_on": string,"treatment_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"client_id"?: string | null,"created_at"?: string,"id"?: string,"method"?: string,"notes"?: string | null,"owner_id"?: string,"paid_on"?: string,"treatment_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"client_id"?: string | null,"created_at"?: string,"id"?: string,"method"?: string,"notes"?: string | null,"owner_id"?: string,"paid_on"?: string,"treatment_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_client_id_owner_id_fkey"
      columns: ["client_id","owner_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "payments_treatment_id_owner_id_fkey"
      columns: ["treatment_id","owner_id"]
isOneToOne: false
      referencedRelation: "treatments"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"products": {
                  Row: {
                    "active": boolean,"brand": string | null,"category": string | null,"created_at": string,"id": string,"min_stock": number,"name": string,"notes": string | null,"owner_id": string,"package_size": number,"purchase_price": number,"quantity_available": number,"unit": string,"unit_cost": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"brand"?: string | null,"category"?: string | null,"created_at"?: string,"id"?: string,"min_stock"?: number,"name": string,"notes"?: string | null,"owner_id"?: string,"package_size": number,"purchase_price"?: number,"quantity_available"?: number,"unit": string,"unit_cost"?: never,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"brand"?: string | null,"category"?: string | null,"created_at"?: string,"id"?: string,"min_stock"?: number,"name"?: string,"notes"?: string | null,"owner_id"?: string,"package_size"?: number,"purchase_price"?: number,"quantity_available"?: number,"unit"?: string,"unit_cost"?: never,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "approaching_window_days": number,"created_at": string,"display_name": string,"id": string,"message_templates": NonNullable<Json>,"phone": string | null,"retention_years": number,"salon_name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approaching_window_days"?: number,"created_at"?: string,"display_name"?: string,"id": string,"message_templates"?: NonNullable<Json>,"phone"?: string | null,"retention_years"?: number,"salon_name"?: string,"updated_at"?: string
                  }
                  Update: {
                    "approaching_window_days"?: number,"created_at"?: string,"display_name"?: string,"id"?: string,"message_templates"?: NonNullable<Json>,"phone"?: string | null,"retention_years"?: number,"salon_name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"service_maintenance_rules": {
                  Row: {
                    "created_at": string,"enabled": boolean,"id": string,"max_days": number,"min_days": number,"notes": string | null,"owner_id": string,"recommended_days": number,"requires_evaluation": boolean,"service_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"enabled"?: boolean,"id"?: string,"max_days": number,"min_days": number,"notes"?: string | null,"owner_id"?: string,"recommended_days": number,"requires_evaluation"?: boolean,"service_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"enabled"?: boolean,"id"?: string,"max_days"?: number,"min_days"?: number,"notes"?: string | null,"owner_id"?: string,"recommended_days"?: number,"requires_evaluation"?: boolean,"service_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "service_maintenance_rules_service_id_owner_id_fkey"
      columns: ["service_id","owner_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"services": {
                  Row: {
                    "active": boolean,"category": string,"created_at": string,"default_duration_minutes": number,"default_price": number,"id": string,"name": string,"owner_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category"?: string,"created_at"?: string,"default_duration_minutes"?: number,"default_price"?: number,"id"?: string,"name": string,"owner_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"category"?: string,"created_at"?: string,"default_duration_minutes"?: number,"default_price"?: number,"id"?: string,"name"?: string,"owner_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"treatment_products": {
                  Row: {
                    "created_at": string,"id": string,"owner_id": string,"product_brand": string | null,"product_id": string | null,"product_name": string,"quantity": number,"total_cost": number | null,"treatment_id": string,"unit": string,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"owner_id"?: string,"product_brand"?: string | null,"product_id"?: string | null,"product_name": string,"quantity": number,"total_cost"?: never,"treatment_id": string,"unit": string,"unit_cost"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"owner_id"?: string,"product_brand"?: string | null,"product_id"?: string | null,"product_name"?: string,"quantity"?: number,"total_cost"?: never,"treatment_id"?: string,"unit"?: string,"unit_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "treatment_products_product_id_owner_id_fkey"
      columns: ["product_id","owner_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "treatment_products_treatment_id_owner_id_fkey"
      columns: ["treatment_id","owner_id"]
isOneToOne: false
      referencedRelation: "treatments"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                },"treatments": {
                  Row: {
                    "appointment_id": string | null,"client_id": string,"color_formula": string | null,"created_at": string,"description": string | null,"discount": number,"final_price": number | null,"id": string,"next_maintenance_on": string | null,"owner_id": string,"performed_on": string,"price": number,"products_cost": number,"service_category": string,"service_id": string | null,"service_name": string,"status": string,"technical_notes": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appointment_id"?: string | null,"client_id": string,"color_formula"?: string | null,"created_at"?: string,"description"?: string | null,"discount"?: number,"final_price"?: never,"id"?: string,"next_maintenance_on"?: string | null,"owner_id"?: string,"performed_on"?: string,"price"?: number,"products_cost"?: number,"service_category"?: string,"service_id"?: string | null,"service_name": string,"status"?: string,"technical_notes"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "appointment_id"?: string | null,"client_id"?: string,"color_formula"?: string | null,"created_at"?: string,"description"?: string | null,"discount"?: number,"final_price"?: never,"id"?: string,"next_maintenance_on"?: string | null,"owner_id"?: string,"performed_on"?: string,"price"?: number,"products_cost"?: number,"service_category"?: string,"service_id"?: string | null,"service_name"?: string,"status"?: string,"technical_notes"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "treatments_appointment_id_owner_id_fkey"
      columns: ["appointment_id","owner_id"]
isOneToOne: false
      referencedRelation: "appointments"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "treatments_client_id_owner_id_fkey"
      columns: ["client_id","owner_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id","owner_id"]
    },{
      foreignKeyName: "treatments_service_id_owner_id_fkey"
      columns: ["service_id","owner_id"]
isOneToOne: false
      referencedRelation: "services"
      referencedColumns: ["id","owner_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "anonymize_client":
{ Args: { "p_client_id": string }; Returns: undefined
                           },
"bootstrap_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"lisbon_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"refresh_maintenance_cycle":
{ Args: { "p_client_id": string,"p_service_id": string }; Returns: undefined
                           },
"register_product_purchase":
{ Args: { "p_packages": number,"p_product_id": string,"p_register_expense"?: boolean,"p_spent_on"?: string,"p_total_price": number }; Returns: undefined
                           },
"save_treatment":
{ Args: { "p_data": Json,"p_treatment_id": string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
