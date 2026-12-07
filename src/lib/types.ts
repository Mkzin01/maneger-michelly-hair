import type { Database } from './database.types'

type T = Database['public']['Tables']
export type Row<K extends keyof T> = T[K]['Row']
export type Insert<K extends keyof T> = T[K]['Insert']
export type Update<K extends keyof T> = T[K]['Update']

export type Profile = Row<'profiles'>
export type Client = Row<'clients'>
export type Service = Row<'services'>
export type MaintenanceRule = Row<'service_maintenance_rules'>
export type Appointment = Row<'appointments'>
export type Treatment = Row<'treatments'>
export type TreatmentProduct = Row<'treatment_products'>
export type Product = Row<'products'>
export type Expense = Row<'expenses'>
export type Payment = Row<'payments'>
export type MaintenanceReminder = Row<'maintenance_reminders'>
export type ClientPhoto = Row<'client_photos'>
export type ContactRecord = Row<'contact_history'>
export type ConsentRecord = Row<'consent_records'>

export type ServiceWithRule = Service & { rule: MaintenanceRule | null }
