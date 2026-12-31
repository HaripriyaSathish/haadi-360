import { Award, Briefcase, Compass, Eye, FileText, FormInput, GraduationCap, Heart, House, Image, Info, LayoutTemplate, List, Mail, MapPin, Megaphone, Menu, MessageCircle, Newspaper, PanelBottom, Phone, Shield, Star, Target, Type, Users } from 'lucide-react'

const map = { layout: LayoutTemplate, menu: Menu, footer: PanelBottom, message: MessageCircle, home: House, image: Image, list: List, users: Users, briefcase: Briefcase, compass: Compass, star: Star, megaphone: Megaphone, info: Info, eye: Eye, target: Target, heart: Heart, award: Award, badge: Award, text: Type, graduation: GraduationCap, news: Newspaper, form: FormInput, phone: Phone, map: MapPin, shield: Shield, file: FileText, mail: Mail }
export const sectionIcon = (name) => map[name] || FileText
