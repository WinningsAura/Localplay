import { ottawaCommunities } from "./ottawaCommunities";
import { torontoCommunities } from "./torontoCommunities";

export const ontarioCommunityReference: Record<string, string[]> = {
  Aurora: ["Aurora Heights", "Aurora Highlands", "Aurora Grove", "Aurora Village", "Bayview Northeast", "Bayview Southeast", "Bayview Wellington", "Hills of St. Andrew", "Rural Aurora"],
  Ajax: ["Audley", "Blue Grass Meadows", "Central Ajax", "Duffins Bay", "Hermitage", "Lakeside", "Nottingham", "Pickering Beach", "Riverside", "Salem Heights", "Southwood", "Westney Heights"],
  Barrie: ["Allandale", "Ardagh", "Bayshore", "Codrington", "Downtown Barrie", "Eastview", "Holly", "Letitia Heights", "Painswick", "Sunnidale"],
  "Bradford West Gwillimbury": ["Bradford", "Bond Head", "Coulson's Hill", "Dunkerron", "Gilford", "Newton Robinson"],
  Burlington: ["Aldershot", "Alton Village", "Brant", "Central Burlington", "Headon Forest", "Millcroft", "Mountainside", "Orchard", "Palmer", "Roseland", "Shoreacres", "Tansley", "Tyandaga"],
  Brampton: ["Bramalea", "Bram West", "Castlemore", "Credit Valley", "Downtown Brampton", "Fletcher's Creek", "Fletcher's Meadow", "Gore Meadows", "Heart Lake", "Huttonville", "Mount Pleasant", "Northwood Park", "Peel Village", "Professor's Lake", "Springbrook", "Snelgrove"],
  Brock: ["Beaverton", "Cannington", "Sunderland", "Manilla", "Port Bolster", "Sonya", "Wilfrid"],
  Caledon: ["Alton", "Belfountain", "Bolton", "Caledon East", "Caledon Village", "Cheltenham", "Inglewood", "Mono Mills", "Palgrave", "Terra Cotta"],
  Clarington: ["Bowmanville", "Courtice", "Newcastle", "Orono", "Enniskillen", "Hampton", "Newtonville", "Solina", "Tyrone"],
  Clearview: ["Brentwood", "Creemore", "Duntroon", "Glen Huron", "New Lowell", "Nottawa", "Singhampton", "Stayner"],
  Hamilton: ["Ancaster", "Binbrook", "Dundas", "Flamborough", "Glanbrook", "Hamilton", "Stoney Creek", "Waterdown"],
  Innisfil: ["Alcona", "Bell Ewart", "Big Bay Point", "Churchill", "Cookstown", "Gilford", "Innisfil Heights", "Lefroy", "Sandy Cove", "Stroud"],
  "East Gwillimbury": ["Holland Landing", "Mount Albert", "Queensville", "River Drive Park", "Sharon"],
  Georgina: ["Baldwin", "Jackson's Point", "Keswick", "Pefferlaw", "Sutton", "Udora"],
  "Halton Hills": ["Acton", "Georgetown", "Glen Williams", "Limehouse", "Norval", "Stewarttown"],
  King: ["Ansnorveldt", "King City", "Kettleby", "Laskay", "Nobleton", "Schomberg"],
  Markham: ["Berczy Village", "Box Grove", "Buttonville", "Cachet", "Cathedraltown", "Cornell", "Greensborough", "Markham Village", "Milliken", "Thornhill", "Unionville", "Wismer"],
  Milton: ["Beaty", "Bowes", "Bronte Meadows", "Campbellville", "Clarke", "Coates", "Dempsey", "Ford", "Harrison", "Moffat", "Nassagaweya", "Old Milton", "Scott", "Walker", "Willmott"],
  Mississauga: ["Applewood", "Central Erin Mills", "Churchill Meadows", "Clarkson", "Cooksville", "Creditview", "Downtown Mississauga", "East Credit", "Erin Mills", "Erindale", "Fairview", "Hurontario", "Lakeview", "Lisgar", "Lorne Park", "Malton", "Meadowvale", "Meadowvale Village", "Mineola", "Mississauga Valleys", "Port Credit", "Rathwood", "Sheridan", "Streetsville"],
  "New Tecumseth": ["Alliston", "Beeton", "Tottenham"],
  Newmarket: ["Armitage", "Bristol-London", "Central Newmarket", "College Manor", "Glenway Estates", "Huron Heights", "Leslie Valley", "Stonehaven", "Woodland Hill", "Wyndham Village"],
  Orillia: ["Atherley", "Downtown Orillia", "North Ward", "South Ward", "West Ridge"],
  Oshawa: ["Centennial", "Downtown Oshawa", "Donevan", "Eastdale", "Kedron", "Lakeview", "McLaughlin", "Northwood", "O'Neill", "Pinecrest", "Samac", "Taunton", "Vanier", "Windfields"],
  Oakville: ["Bronte", "College Park", "Falgarwood", "Glen Abbey", "Iroquois Ridge", "Joshua Creek", "Kerr Village", "Old Oakville", "Palermo", "River Oaks", "Rural Oakville", "Sheridan", "West Oak Trails"],
  Ottawa: [...ottawaCommunities],
  Pickering: ["Amberlea", "Bay Ridges", "Blue Grass Meadows", "Brock Ridge", "Claremont", "Dunbarton", "Frenchman's Bay", "Green River", "Highbush", "Liverpool", "Rougemount", "Rosebank", "Seaton", "West Shore", "Whitevale"],
  Penetanguishene: ["Downtown Penetanguishene", "Lepage", "Payette", "Polish Settlement", "Robert Street", "Sandy Bay"],
  Springwater: ["Anten Mills", "Centre Vespra", "Elmvale", "Grenfel", "Hillsdale", "Midhurst", "Minesing", "Phelpston", "Snow Valley"],
  "Richmond Hill": ["Bayview Hill", "Beverley Acres", "Carrville", "Crosby", "Devonsleigh", "Elgin Mills", "Jefferson", "Lake Wilcox", "Langstaff", "Mill Pond", "North Richvale", "Oak Ridges", "Observatory", "Richvale", "Rouge Woods", "South Richvale", "Westbrook"],
  Scugog: ["Blackstock", "Caesarea", "Greenbank", "Manchester", "Nestleton", "Port Perry", "Prince Albert", "Seagrave", "Utica"],
  Toronto: [...torontoCommunities],
  Uxbridge: ["Coppins Corners", "Goodwood", "Leaskdale", "Sandford", "Siloam", "Udora", "Uxbridge", "Zephyr"],
  Vaughan: ["Beverley Glen", "Concord", "Kleinburg", "Maple", "Patterson", "Sonoma Heights", "Thornhill", "Vellore Village", "Woodbridge"],
  "Wasaga Beach": ["Allenwood Beach", "Beach Area 1", "Downtown Wasaga Beach", "New Wasaga", "Wasaga Sands", "West End"],
  Whitby: ["Ashburn", "Blue Grass Meadows", "Brooklin", "Downtown Whitby", "Lynde Creek", "Myrtle", "Myrtle Station", "Port Whitby", "Pringle Creek", "Rolling Acres", "Taunton North", "Williamsburg"],
  "Whitchurch-Stouffville": ["Ballantrae", "Bloomington", "Gormley", "Lemonville", "Musselman's Lake", "Ringwood", "Stouffville", "Vandorf"],
};

const aliases: Record<string, string[]> = {
  Scarborough: ["scarborough"],
  "Downtown Barrie": ["downtown barrie", "barrie downtown"], "Central Burlington": ["central burlington", "downtown burlington"],
  "Downtown Oshawa": ["downtown oshawa", "oshawa downtown"], "Downtown Whitby": ["downtown whitby", "whitby downtown"],
  "Downtown Orillia": ["downtown orillia", "orillia downtown"], "Downtown Penetanguishene": ["downtown penetanguishene", "penetanguishene downtown"],
  "Downtown Wasaga Beach": ["downtown wasaga", "wasaga beach downtown"],
};
const normalized = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("en-CA");
export function ontarioCommunityMatches(municipality: string, value: string) {
  const text = normalized(value); return (ontarioCommunityReference[municipality] || []).filter((community) => (aliases[community] || [community]).some((term) => text.includes(normalized(term))));
}
