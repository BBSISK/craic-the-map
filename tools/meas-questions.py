import json, math, random, re
W="https://en.wikipedia.org/wiki/"
CSO22="https://www.cso.ie/en/csolatestnews/pressreleases/2023pressreleases/pressstatementcensusofpopulation2022-summaryresults/"
CNTY=W+"List_of_Irish_counties_by_population"
MTN=W+"List_of_mountains_in_Ireland"
STAD=W+"List_of_stadiums_in_Ireland"
LIVE="https://www.cso.ie/en/releasesandpublications/ep/p-clsjf/cropsandlivestocksurveyfinalresultsjune2025"
P8="https://www.cso.ie/en/releasesandpublications/ep/p-cpp8/censusofpopulation2022profile8-theirishlanguageandeducation/irishlanguageandthegaeltacht/"
MILK="https://www.cso.ie/en/releasesandpublications/ep/p-ms/milkstatisticsdecember2024/"
POP=5149139
Y=31557600
def S(name,url):return {"name":name,"url":url}
Q=[]
def add(id,l,q,unit,a,fact,src,factors=None,lo=None,hi=None):
    d=dict(id=id,l=l,q=q,unit=unit,a=a,fact=fact,src=src)
    if factors:d["fermi"]=True;d["factors"]=factors
    if lo is not None:d["lo"]=lo;d["hi"]=hi
    Q.append(d)
def F(label,v,op="×",unit="",fixed=False,assume=False):
    d=dict(label=label,v=v,op=op)
    if unit:d["unit"]=unit
    if fixed:d["fixed"]=True
    if assume:d["assume"]=True
    return d
def prod(fs):
    p=1
    for f in fs:p=p/f["v"] if f["op"]=="÷" else p*f["v"]
    return p
def fermi(id,l,q,unit,fs,fact,src,lo=None,hi=None):
    add(id,l,q,unit,float('%.5g'%prod(fs)),fact,src,fs,lo,hi)

# ---------------- level 1: quick guess (first 3 = original day sets) ----------------
add("leitrim",1,"How many people live in Co. Leitrim?","people",35199,"Leitrim is the least populated county in the State, but it grew 10% between 2016 and 2022.",S("CSO, Census 2022","https://www.cso.ie/en/csolatestnews/pressreleases/2023pressreleases/pressstatementcensusofpopulation2022-summaryresultsleitrim/"),lo=3,hi=6.2)
add("tds",1,"How many TDs sit in the Dáil?","TDs",174,"The 34th Dáil, elected in November 2024, has 174 seats, 14 more than the one before.",S("Oireachtas, 34th Dáil",W+"34th_D%C3%A1il"),lo=0.7,hi=3.4)
add("state",1,"How many people were in the Republic on census night 2022?","people",5149139,"It was the first census since 1851 to count more than five million people in the State.",S("CSO, Census 2022",CSO22),lo=5,hi=8.2)
add("dublinpop",1,"How many people live in Co. Dublin?","people",1458154,"Dublin holds more than one in four of everyone in the State.",S("CSO, Census 2022",CNTY))
add("croke",1,"How many people can Croke Park hold?","people",82300,"Croke Park is the biggest stadium in Ireland and one of the biggest in Europe. 69,500 of its places are seats.",S("List of stadiums in Ireland",STAD))
add("corkpop",1,"How many people live in Co. Cork?","people",584156,"Cork is the biggest county in Ireland by area, 7,508 km², and the second most populated in the State after Dublin.",S("CSO, Census 2022",CNTY))
add("aviva",1,"How many fans can the Aviva Stadium seat?","people",51700,"Every one of the Aviva's 51,700 places is a seat. It opened in 2010 on the site of old Lansdowne Road.",S("List of stadiums in Ireland",STAD))
add("galwaypop",1,"How many people live in Co. Galway, city included?","people",277737,"Galway is the most populated county in Connacht by a long way: Mayo, next, has about 138,000.",S("CSO, Census 2022",CNTY))
add("kells",1,"How many pages are in the Book of Kells?","pages",680,"340 calfskin leaves, 680 pages, each about 33 by 25 cm. It was made around 800 AD.",S("Book of Kells",W+"Book_of_Kells"))
add("kerrypop",1,"How many people live in Co. Kerry?","people",156458,"That's about 33 people per km². Dublin has about 1,580.",S("CSO, Census 2022",CNTY))
add("semple",1,"What's the capacity of Semple Stadium in Thurles?","people",45690,"Semple Stadium is the second biggest GAA ground. Thurles is also where the GAA was founded, in Hayes' Hotel in 1884.",S("List of stadiums in Ireland",STAD))
add("donegalpop",1,"How many people live in Co. Donegal?","people",167084,"Donegal has the largest Gaeltacht area by size, about 1,500 km².",S("CSO, Census 2022",CNTY))
add("fastnetblocks",1,"How many granite blocks were used to build the Fastnet lighthouse?","blocks",2047,"2,047 dovetailed blocks of Cornish granite, laid from 1899. The light went into service in 1904.",S("Fastnet Rock",W+"Fastnet_Rock"))
add("longfordpop",1,"How many people live in Co. Longford?","people",46751,"Longford is the second least populated county in the State, after Leitrim.",S("CSO, Census 2022",CNTY))
add("thomond",1,"How many people can Thomond Park in Limerick hold?","people",25600,"About 15,100 of those places are seats. Munster beat the All Blacks there in 1978.",S("List of stadiums in Ireland",STAD))
add("mayopop",1,"How many people live in Co. Mayo?","people",137970,"Mayo is the third biggest county in Ireland by area, after Cork and Galway.",S("CSO, Census 2022",CNTY))
add("fitzgerald",1,"How many people can Fitzgerald Stadium in Killarney hold?","people",38000,"Only about 9,000 places are seats. It's the home of Kerry football, with the Reeks behind it.",S("List of stadiums in Ireland",STAD))
add("kilkennypop",1,"How many people live in Co. Kilkenny?","people",104160,"That's about three Leitrims' worth of people.",S("CSO, Census 2022",CNTY))
add("antrimpop",1,"How many people live in Co. Antrim (2021 census)?","people",651321,"Antrim is the second most populated county on the island, after Dublin.",S("NISRA Census 2021, via list of counties by population",CNTY))
add("fermanaghpop",1,"How many people live in Co. Fermanagh (2021 census)?","people",63585,"Fermanagh is the least populated of the six counties in Northern Ireland.",S("NISRA Census 2021, via list of counties by population",CNTY))

# ---------------- level 2: measure it ----------------
add("spire",2,"How tall is the Spire on O'Connell Street?","metres",120,"The stainless-steel Spire is 120 m tall but only 3 m wide at its base. It was finished in January 2003.",S("Spire of Dublin",W+"Spire_of_Dublin"),lo=0.6,hi=3.3)
add("shannon",2,"How long is the River Shannon, estuary included?","km",360.5,"258 km of that is freshwater river; the last 102 km below Limerick is tidal estuary.",S("River Shannon",W+"River_Shannon"),lo=1,hi=4)
add("carrauntoohil",2,"How high is Carrauntoohil, Ireland's highest mountain?","metres",1038.6,"Carrauntoohil (Corrán Tuathail) in the MacGillycuddy's Reeks is 1,038.6 m, about 8½ Spires stacked up.",S("Carrauntoohil",W+"Carrauntoohil"),lo=1.8,hi=4.2)
add("moher",2,"How high are the Cliffs of Moher at their highest?","metres",214,"They reach 214 m just north of O'Brien's Tower and run for about 14 km.",S("Cliffs of Moher",W+"Cliffs_of_Moher"))
add("lugnaquilla",2,"How high is Lugnaquilla, the highest mountain in Leinster?","metres",925,"Lugnaquilla in Wicklow is 925 m, the highest point in Ireland outside Kerry.",S("List of mountains in Ireland",MTN))
add("liffey",2,"How long is the River Liffey?","km",132,"The Liffey rises in the Wicklow Mountains, not far from Dublin, but loops west through Kildare before reaching the sea.",S("River Liffey",W+"River_Liffey"))
add("hapenny",2,"How long is the Ha'penny Bridge?","metres",43,"43 m of cast iron, opened in 1816. Crossing it cost a ha'penny.",S("Ha'penny Bridge",W+"Ha%27penny_Bridge"))
add("croaghpatrick",2,"How high is Croagh Patrick?","metres",764,"Thousands climb the Reek on the last Sunday of July, Reek Sunday, some of them barefoot.",S("List of mountains in Ireland",MTN))
add("porttunnel",2,"How long is the Dublin Port Tunnel?","km",4.5,"The tunnel is 4.5 km and the whole project 5.6 km. It opened in 2006 and cost about €752 million.",S("Dublin Port Tunnel",W+"Dublin_Port_Tunnel"))
add("skellig",2,"How high is Skellig Michael at its peak?","metres",218,"The island's highest point is 218 m, and about 600 stone steps climb it. Monks lived there from around the 6th to 8th century.",S("Skellig Michael",W+"Skellig_Michael"))
add("phoenixpark",2,"How big is the Phoenix Park, in hectares?","hectares",707,"707 hectares (1,750 acres), home to Áras an Uachtaráin, Dublin Zoo and 400 to 450 fallow deer.",S("Phoenix Park",W+"Phoenix_Park"))
add("errigal",2,"How high is Errigal in Donegal?","metres",751,"Errigal is the highest peak in Donegal and the tallest of the Seven Sisters.",S("List of mountains in Ireland",MTN))
add("poolbeg",2,"How tall are the Poolbeg chimneys?","metres",207.8,"The taller of the pair is 207.8 m, among the tallest structures in Ireland and taller than the Spire.",S("Poolbeg Generating Station",W+"Poolbeg_Generating_Station"))
add("wellington",2,"How tall is the Wellington Monument in the Phoenix Park?","metres",62,"At 62 m it's the tallest obelisk in Europe.",S("Phoenix Park",W+"Phoenix_Park"))
add("coastline",2,"How long is the coastline of the island of Ireland?","km",7524,"7,524 km: more than 15 times the length of the island from north to south.",S("Geography of Ireland",W+"Geography_of_Ireland"))
add("donard",2,"How high is Slieve Donard, the highest mountain in Northern Ireland?","metres",850,"Slieve Donard rises straight up from Newcastle, where the Mountains of Mourne sweep down to the sea.",S("List of mountains in Ireland",MTN))
add("fastnet",2,"How tall is the Fastnet lighthouse?","metres",54,"The Fastnet light is 54 m tall and stands 13 km off the Cork coast. It's called Ireland's Teardrop.",S("Fastnet Rock",W+"Fastnet_Rock"))
add("galtymore",2,"How high is Galtymore?","metres",918,"Galtymore is the highest point in Tipperary and Limerick, which share it.",S("List of mountains in Ireland",MTN))
add("runway",2,"How long is the longest runway at Dublin Airport?","metres",3110,"Runway 10L/28R is 3,110 m. The airport opened in 1940 with a flight to Liverpool.",S("Dublin Airport",W+"Dublin_Airport"))
add("northsouth",2,"How long is the island of Ireland from north to south?","km",480,"About 480 km north to south and 275 km east to west.",S("Geography of Ireland",W+"Geography_of_Ireland"))

# ---------------- level 3: Irish life ----------------
add("dailyirish",3,"How many people speak Irish every day outside school or college?","people",71968,"Nearly 1.9 million said they could speak Irish in 2022, but only about 72,000 used it daily outside education.",S("CSO, Census 2022 Profile 8",P8),lo=2.6,hi=6.8)
add("sheep",3,"How many sheep are there in the State?","sheep",5098500,"That's roughly one sheep for every person in the country. There are also 6.9 million cattle.",S("CSO, Crops and Livestock Survey June 2025",LIVE),lo=4,hi=8)
add("canirish",3,"How many people said they can speak Irish in Census 2022?","people",1873997,"That's about 40% of people aged three and over. About 10% of them said they speak it very well.",S("CSO, Census 2022 Profile 8",P8),lo=4.2,hi=7.6)
add("cattle",3,"How many cattle are there in the State?","cattle",6904800,"About 1.3 cattle for every person. 1.59 million of them are dairy cows.",S("CSO, Crops and Livestock Survey June 2025",LIVE))
add("airport",3,"How many passengers used Dublin Airport in 2024?","passengers",34623260,"A record 34.6 million, up from 31.9 million in 2023.",S("Dublin Airport",W+"Dublin_Airport"))
add("gaeltachtpop",3,"How many people live in the Gaeltacht?","people",102973,"About 2% of the population. Two-thirds of them can speak Irish.",S("Gaeltacht (Census 2022)",W+"Gaeltacht"))
add("births",3,"How many births were registered in Ireland in 2024?","births",54062,"About 148 a day, or one every ten minutes.",S("CSO, Vital Statistics Yearly Summary 2024","https://www.cso.ie/en/releasesandpublications/ep/p-vsys/vitalstatisticsyearlysummary2024/"))
add("wfh",3,"How many workers worked from home for at least part of the week in 2022?","workers",747961,"About a third of all workers.",S("CSO, Census 2022",CSO22))
add("noreligion",3,"How many people ticked 'No religion' in Census 2022?","people",736210,"Up from 451,941 in 2016. 69% still said Roman Catholic.",S("CSO, Census 2022",CSO22))
add("dairycows",3,"How many dairy cows are there in the State?","cows",1587900,"Together they gave 8.4 billion litres of milk to creameries in 2024.",S("CSO, Crops and Livestock Survey June 2025",LIVE))
add("timecapsule",3,"How many households filled in the Census 2022 time capsule?","households",348443,"About 19% of households wrote a note for the future. It will be opened in 2122.",S("CSO, Census 2022",CSO22))
add("gaeltachtdaily",3,"How many people in the Gaeltacht speak Irish daily outside education?","people",20261,"20,261 in 2022, out of about 103,000 people living in the Gaeltacht.",S("Gaeltacht (Census 2022)",W+"Gaeltacht"))
add("noncitizens",3,"How many people living here in 2022 were not Irish citizens?","people",631785,"About 12% of usual residents. A further 170,597 held dual Irish citizenship.",S("CSO, Census 2022",CSO22))
add("volunteers",3,"How many people said they volunteer in Census 2022?","people",711379,"711,379 people, and nearly 300,000 of them volunteer in sport.",S("CSO, Census 2022",CSO22))
add("moherv",3,"How many people visited the Cliffs of Moher visitor centre in 2018?","visitors",1580010,"A record year. About 1.1 million came in 2022 as tourism recovered.",S("Cliffs of Moher",W+"Cliffs_of_Moher"))
add("dualcit",3,"How many people held dual Irish citizenship in 2022?","people",170597,"Up 63% since 2016.",S("CSO, Census 2022",CSO22))
add("renters",3,"How many households were renting privately in 2022?","households",330632,"Up 7% since 2016.",S("CSO, Census 2022",CSO22))
add("creche",3,"How many children under 15 were in a crèche or similar in 2022?","children",139899,"A further 92,118 were minded by an unpaid relative.",S("CSO, Census 2022",CSO22))
add("avgage",3,"What was the average age in the State in 2022?","years",38.8,"Up from 37.4 in 2016 and 36.1 in 2011: the country is getting older.",S("CSO, Census 2022",CSO22))
add("females",3,"How many females were counted in Census 2022?","people",2604590,"There were 2,544,549 males: about 98 males for every 100 females.",S("CSO, Census 2022",CSO22))

# ---------------- level 4: Fermi ----------------
fermi("babies",4,"How many babies are born in Ireland on an average day?","babies",[F("People in Ireland",5149139,unit="people"),F("Births a year per 1,000 people",10.5,unit="births"),F("Per 1,000",1000,"÷",fixed=True),F("Days in a year",365,"÷",fixed=True)],"54,062 births were registered in 2024. That's about 148 a day, or one every ten minutes.",S("CSO, Vital Statistics Yearly Summary 2024","https://www.cso.ie/en/releasesandpublications/ep/p-vsys/vitalstatisticsyearlysummary2024/"),lo=0,hi=4)
fermi("waw",4,"How many hours would it take to walk the whole Wild Atlantic Way?","hours",[F("Length of the route",2500,unit="km"),F("Walking speed",5,"÷",unit="km/h",assume=True)],"The route runs 2,500 km from Malin Head to Kinsale. At 5 km/h that's 500 hours: walk 8 hours a day and you'd finish in about two months.",S("Fáilte Ireland (route length); walking pace assumed 5 km/h","https://www.failteireland.ie/FailteIreland/media/WebsiteStructure/flipper/Buyers_Guide_Group_FIT_Organisers/files/assets/basic-html/page-50.html"),lo=0.8,hi=4.4)
fermi("handshake",4,"If you shook hands with everyone in the State, one a second without stopping, how many days would it take?","days",[F("People in the State",5149139,unit="handshakes"),F("Seconds in a day",86400,"÷",fixed=True)],"5.15 million handshakes at one a second is about 60 days nonstop. With 8 hours' sleep a night it's closer to three months.",S("CSO, Census 2022 (population)",CSO22),lo=0,hi=3.6)
fermi("crokestate",4,"How many full Croke Parks would it take to seat everyone in the State?","Croke Parks",[F("People in the State",POP,unit="people"),F("Croke Park capacity",82300,"÷",unit="people")],"About 63 full Croke Parks. Dublin alone would fill it nearly 18 times.",S("CSO Census 2022; Croke Park capacity",STAD))
fermi("shannonwalk",4,"How many hours would it take to walk the length of the Shannon?","hours",[F("Length of the Shannon",360.5,unit="km"),F("Walking speed",5,"÷",unit="km/h",assume=True)],"About 72 hours of walking: nine 8-hour days from the Shannon Pot in Cavan to Loop Head.",S("River Shannon (length); pace assumed 5 km/h",W+"River_Shannon"))
fermi("spires",4,"How many Spires stacked on top of each other would reach the top of Carrauntoohil?","Spires",[F("Height of Carrauntoohil",1038.6,unit="m"),F("Height of the Spire",120,"÷",unit="m")],"Just under 9 Spires (8.7) would reach Ireland's highest summit.",S("Carrauntoohil; Spire of Dublin",W+"Carrauntoohil"))
fermi("milkpp",4,"How many litres of milk do Irish creameries take in per person, per day?","litres",[F("Milk taken in during 2024",8.4279e9,unit="litres"),F("People in the State",POP,"÷",unit="people"),F("Days in 2024",366,"÷",fixed=True)],"About 4.5 litres per person per day, far more than we drink. Most becomes butter, cheese and powder for export.",S("CSO Milk Statistics 2024; Census 2022",MILK))
fermi("airportday",4,"How many passengers pass through Dublin Airport on an average day?","passengers",[F("Passengers in 2024",34623260,unit="passengers"),F("Days in 2024",366,"÷",fixed=True)],"About 95,000 a day: more than a full Croke Park every single day.",S("Dublin Airport",W+"Dublin_Airport"))
fermi("sheepkm",4,"On average, how many sheep are there per square kilometre of the State?","sheep per km²",[F("Sheep",5098500,unit="sheep"),F("Area of the State",70273,"÷",unit="km²")],"About 73 sheep per km², not far off the 73 people per km².",S("CSO Crops and Livestock June 2025; State area",LIVE))
fermi("dubdens",4,"How many people live in each square kilometre of Co. Dublin?","people per km²",[F("People in Co. Dublin",1458154,unit="people"),F("Area of Co. Dublin",922,"÷",unit="km²")],"About 1,580 per km², nearly 50 times as dense as Kerry.",S("Census 2022; County Dublin",W+"County_Dublin"))
fermi("phoenixpitch",4,"How many full-size GAA pitches would fit in the Phoenix Park?","pitches",[F("Area of the Phoenix Park",707,unit="hectares"),F("Square metres in a hectare",10000,fixed=True),F("Pitch length",145,"÷",unit="m"),F("Pitch width",90,"÷",unit="m")],"About 540 of the biggest allowed pitches (145 × 90 m).",S("Phoenix Park; Gaelic football pitch size",W+"Gaelic_football"))
fermi("leitrims",4,"How many Leitrims' worth of people live in Co. Dublin?","Leitrims",[F("People in Co. Dublin",1458154,unit="people"),F("People in Co. Leitrim",35199,"÷",unit="people")],"Dublin has about 41 times as many people as Leitrim.",S("CSO, Census 2022",CNTY))
fermi("kerrydens",4,"How many people live in each square kilometre of Co. Kerry?","people per km²",[F("People in Co. Kerry",156458,unit="people"),F("Area of Co. Kerry",4807,"÷",unit="km²")],"About 33 per km², less than half the national average of about 73.",S("Census 2022; County Kerry",W+"County_Kerry"))
fermi("tunnelbridges",4,"How many Ha'penny Bridges laid end to end would stretch the length of the Dublin Port Tunnel?","bridges",[F("Port Tunnel length",4500,unit="m"),F("Ha'penny Bridge length",43,"÷",unit="m")],"About 105 Ha'penny Bridges.",S("Dublin Port Tunnel; Ha'penny Bridge",W+"Dublin_Port_Tunnel"))
fermi("liffeywaw",4,"How many River Liffeys laid end to end would cover the Wild Atlantic Way?","Liffeys",[F("Wild Atlantic Way",2500,unit="km"),F("River Liffey",132,"÷",unit="km")],"About 19 Liffeys.",S("Fáilte Ireland; River Liffey",W+"River_Liffey"))
fermi("airportcroke",4,"Dublin Airport's 2024 passengers would fill Croke Park how many times?","Croke Parks",[F("Passengers in 2024",34623260,unit="passengers"),F("Croke Park capacity",82300,"÷",unit="people")],"About 420 times: more than once a day, every day.",S("Dublin Airport; List of stadiums in Ireland",W+"Dublin_Airport"))
fermi("phoenixdublin",4,"How many Phoenix Parks would fit inside Co. Dublin?","Phoenix Parks",[F("Area of Co. Dublin",922,unit="km²"),F("Area of the Phoenix Park",7.07,"÷",unit="km²")],"About 130. The park covers less than 1% of the county.",S("County Dublin; Phoenix Park",W+"Phoenix_Park"))
fermi("shoulders",4,"How many people standing on each other's shoulders would reach the top of Carrauntoohil?","people",[F("Height of Carrauntoohil",1038.6,unit="m"),F("Height of one person to the shoulders",1.7,"÷",unit="m",assume=True)],"About 610 people, if each adds 1.7 m.",S("Carrauntoohil; 1.7 m per person assumed",W+"Carrauntoohil"))
fermi("coastdays",4,"Walking 25 km a day, how many days would it take to walk the whole coast of Ireland?","days",[F("Coastline of Ireland",7524,unit="km"),F("Distance a day",25,"÷",unit="km",assume=True)],"About 300 days: most of a year.",S("Geography of Ireland; 25 km a day assumed",W+"Geography_of_Ireland"))
fermi("perspeaker",4,"For every person who speaks Irish daily outside education, how many people live in the State?","people",[F("People in the State",POP,unit="people"),F("Daily Irish speakers outside education",71968,"÷",unit="people")],"About 72 people for each daily speaker.",S("CSO, Census 2022 Profile 8",P8))

# ---------------- level 5: big Fermi ----------------
fermi("rain",5,"How many litres of rain fall on the Republic in a year?","litres",[F("Area of the State",70273,unit="km²"),F("Rain a year",1.288,unit="metres deep"),F("Litres in 1 km² of water 1 m deep",1e9,fixed=True)],"About 90 trillion litres. Ireland averages 1,288 mm of rain a year, up about 7% on the previous 30-year average.",S("Met Éireann 1991–2020 averages (rain); area 70,273 km²","https://www.gov.ie/en/press-release/5fccc-ireland-has-become-warmer-and-wetter-in-the-last-thirty-years-met-eireann-publishes-irelands-new-climate-averages-for-1991-2020"),lo=9,hi=15.4)
fermi("newgrange",5,"Roughly how many seconds old is Newgrange?","seconds",[F("Years since it was built",5125,unit="years"),F("Seconds in a year",Y,fixed=True)],"Newgrange was built around 3100 BC, about 5,125 years ago. That's around 160 billion seconds, so it's older than Stonehenge and the Giza pyramids.",S("Newgrange (built c. 3100 BC)",W+"Newgrange"),lo=8,hi=14)
fermi("milk",5,"How many litres of milk did Irish creameries take in during 2024?","litres",[F("Dairy cows",1587900,unit="cows"),F("Litres per cow per year",5307,unit="litres")],"8.4 billion litres, almost all from about 1.6 million dairy cows. That works out at roughly 5,300 litres per cow each year.",S("CSO Milk Statistics Dec 2024; Crops and Livestock June 2025 (cows)",MILK),lo=7,hi=11.5)
fermi("neagh",5,"How many litres of water are in Lough Neagh?","litres",[F("Surface area",396,unit="km²"),F("Average depth",8.909,unit="m"),F("Square metres in a km²",1e6,fixed=True),F("Litres in a cubic metre",1000,fixed=True)],"About 3.5 trillion litres. It's the biggest lake in these islands by area, but only about 9 m deep on average.",S("List of loughs of Ireland (area, volume)",W+"List_of_loughs_of_Ireland"))
fermi("risingsec",5,"About how many seconds have passed since the Easter Rising began?","seconds",[F("Years since Easter Monday 1916",110.6,unit="years"),F("Seconds in a year",Y,fixed=True)],"About 3.5 billion seconds since Easter Monday, 24 April 1916.",S("Easter Rising",W+"Easter_Rising"))
fermi("phoenixrain",5,"At Ireland's average rainfall, how many litres of rain fall on the Phoenix Park in a year?","litres",[F("Area of the park",7070000,unit="m²"),F("Rain a year",1.288,unit="m"),F("Litres in a cubic metre",1000,fixed=True)],"About 9 billion litres, enough to fill around 3,600 Olympic swimming pools.",S("Phoenix Park; Met Éireann 1991–2020 average",W+"Phoenix_Park"))
fermi("milkpints",5,"How many pints of milk did Irish creameries take in during 2024?","pints",[F("Milk taken in",8.4279e9,unit="litres"),F("Pints in a litre",1.76,fixed=True)],"About 15 billion pints: roughly 2,900 for every person in the State.",S("CSO Milk Statistics Dec 2024",MILK))
fermi("kellssec",5,"Roughly how many seconds old is the Book of Kells?","seconds",[F("Years since it was made (c. 800 AD)",1226,unit="years"),F("Seconds in a year",Y,fixed=True)],"About 39 billion seconds. It has survived Viking raids, a theft in 1007 and a long stay in Kells.",S("Book of Kells (c. 800 AD)",W+"Book_of_Kells"))
fermi("coaststeps",5,"How many steps would it take to walk the whole coast of Ireland?","steps",[F("Coastline",7524000,unit="m"),F("Length of one step",0.75,"÷",unit="m",assume=True)],"About 10 million steps: 2,000 days of a 5,000-step habit.",S("Geography of Ireland; 0.75 m step assumed",W+"Geography_of_Ireland"))
fermi("farmland",5,"How many square metres of the State are farmland?","m²",[F("Area of the State",70273e6,unit="m²"),F("Share used for agriculture",0.661,unit="(66.1%)")],"About 46 billion m², around two-thirds of the land. Most of it is grass.",S("Agriculture in the Republic of Ireland (CIA estimate)",W+"Agriculture_in_the_Republic_of_Ireland"))
fermi("crowd",5,"Packed 4 to a square metre, how many people could stand in the Phoenix Park?","people",[F("Area of the park",7070000,unit="m²"),F("People per m²",4,unit="people",assume=True)],"About 28 million people: everyone on the island, four times over.",S("Phoenix Park; crowd density assumed",W+"Phoenix_Park"))
fermi("a4island",5,"How many A4 sheets would it take to cover the island of Ireland?","sheets",[F("Area of the island",84421e6,unit="m²"),F("Area of an A4 sheet",0.062370,"÷",unit="m²")],"About 1.35 trillion sheets. An A4 sheet is 21 × 29.7 cm.",S("Geography of Ireland (area 84,421 km²)",W+"Geography_of_Ireland"))
fermi("sheepline",5,"If every sheep in the State stood nose to tail, how many km long would the line be?","km",[F("Sheep",5098500,unit="sheep"),F("Length of a sheep",1.2,unit="m",assume=True),F("Metres in a km",1000,"÷",fixed=True)],"About 6,100 km: most of the way round the coast of Ireland.",S("CSO Crops and Livestock June 2025; sheep length assumed",LIVE))
fermi("hapennysec",5,"Roughly how many seconds old is the Ha'penny Bridge?","seconds",[F("Years since it opened (May 1816)",210.6,unit="years"),F("Seconds in a year",Y,fixed=True)],"About 6.6 billion seconds. Its ha'penny toll ran until 1919.",S("Ha'penny Bridge",W+"Ha%27penny_Bridge"))
fermi("wawline",5,"How many people standing shoulder to shoulder would fill the whole Wild Atlantic Way?","people",[F("Length of the route",2500000,unit="m"),F("Width of one person",0.5,"÷",unit="m",assume=True)],"About 5 million: almost exactly everyone in the State.",S("Fáilte Ireland; 0.5 m per person assumed","https://www.failteireland.ie/FailteIreland/media/WebsiteStructure/flipper/Buyers_Guide_Group_FIT_Organisers/files/assets/basic-html/page-50.html"))
fermi("landpp",5,"How many square metres of the State are there for each person?","m²",[F("Area of the State",70273e6,unit="m²"),F("People in the State",POP,"÷",unit="people")],"About 13,600 m² each: roughly one full-size GAA pitch per person.",S("Census 2022; State area 70,273 km²",CSO22))
fermi("rainpp",5,"How many litres of rain fall on the State each year for every person living here?","litres",[F("Rain on the State a year",9.0512e13,unit="litres"),F("People in the State",POP,"÷",unit="people")],"About 17.6 million litres each, every year.",S("Met Éireann averages; Census 2022","https://www.gov.ie/en/press-release/5fccc-ireland-has-become-warmer-and-wetter-in-the-last-thirty-years-met-eireann-publishes-irelands-new-climate-averages-for-1991-2020"))
fermi("coastsec",5,"Walking nonstop at 5 km/h, how many seconds would it take to walk the coast of Ireland?","seconds",[F("Coastline",7524,unit="km"),F("Walking speed",5,"÷",unit="km/h",assume=True),F("Seconds in an hour",3600,fixed=True)],"About 5.4 million seconds, or about 63 days without stopping.",S("Geography of Ireland; pace assumed 5 km/h",W+"Geography_of_Ireland"))
fermi("airportwalk",5,"If every Dublin Airport passenger in 2024 walked 500 m through the terminal, how many km is that?","km",[F("Passengers in 2024",34623260,unit="passengers"),F("Walk each",0.5,unit="km",assume=True)],"About 17 million km: 45 trips to the Moon.",S("Dublin Airport; 500 m walk assumed",W+"Dublin_Airport"))
fermi("spiresns",5,"How many Spires laid end to end would stretch the length of Ireland, north to south?","Spires",[F("Island north to south",480000,unit="m"),F("Height of the Spire",120,"÷",unit="m")],"About 4,000 Spires.",S("Geography of Ireland; Spire of Dublin",W+"Geography_of_Ireland"))

# ---------- checks + ranges ----------
from collections import Counter
c=Counter(q["l"] for q in Q);print(c);assert all(v==20 for v in c.values())
ids=[q["id"] for q in Q];assert len(set(ids))==100,[i for i in ids if ids.count(i)>1]
span={1:3.4,2:3.4,3:3.6,4:4.6,5:6}
for q in Q:
    r=random.Random(q["id"])
    if "lo" not in q:
        L=math.log10(q["a"]);s=span[q["l"]];p=r.uniform(.3,.7)
        q["lo"]=round(L-p*s,2);q["hi"]=round(q["lo"]+s,2)
    for f in q.get("factors",[]):
        if f.get("fixed"):continue
        L=math.log10(f["v"]);p=r.uniform(.3,.7);f["lo"]=round(L-p*2.6,2);f["hi"]=round(f["lo"]+2.6,2)
# day order: per level, file order (first 3 = original days)
out="/* Meas question bank: 100 questions, 20 per level.\n   l = level 1-5. a = our answer. lo/hi = slider range as powers of ten.\n   Levels 4-5 are Fermi questions: \"factors\" is the break-it-down working; the factors multiply to the answer.\n   fixed:true = a plain conversion the player isn't asked to guess; assume:true = a stated assumption, not a published figure.\n   Generated by tools/meas-questions.py. */\nconst QUESTIONS = [\n"+",\n".join("  "+json.dumps(q,ensure_ascii=False) for q in Q)+"\n];\n"
out+="/* Day n (1 = 11 Dec 2026) takes question (n-1) mod 20 of each level, in the order above, so nothing repeats for 20 days. */\nconst DAYS = Array.from({length:20},(_,d)=>[1,2,3,4,5].map(l=>QUESTIONS.filter(q=>q.l===l)[d].id));\n"
open("/home/user/craic-the-map/public/meas/questions.js","w").write(out)
for q in Q:
    if q.get("factors"):
        print(q["id"],q["a"])
